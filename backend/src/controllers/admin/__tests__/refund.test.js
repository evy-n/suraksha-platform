// Run with: node --test src/controllers/admin/__tests__/refund.test.js
//
// Tests the ATOMIC REFUND CLAIM implementation in billing.controller.js.
// This specifically tests that two concurrent refund attempts cannot both
// call Razorpay — only one wins the PAID -> REFUND_PENDING transition.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');

const dbPath = require.resolve(path.join(__dirname, '../../../config/db.js'));

function installFakePrisma() {
  const payments = new Map(); // id -> payment
  let razorpayRefundCallCount = 0;

  const fakePrisma = {
    payment: {
      async findUnique({ where }) {
        if (where.id) return payments.get(where.id) || null;
        return null;
      },
      async updateMany({ where, data }) {
        const payment = payments.get(where.id);
        if (!payment) return { count: 0 };
        // The critical atomic check: status must match 'PAID'
        if (where.status && payment.status !== where.status) return { count: 0 };
        Object.assign(payment, data);
        return { count: 1 };
      },
      async update({ where, data }) {
        const payment = payments.get(where.id);
        if (!payment) throw new Error('Payment not found');
        Object.assign(payment, data);
        return payment;
      },
    },
    $transaction: async (ops) => {
      const results = [];
      for (const op of ops) {
        // Simplified transaction execution for our test scenario
        if (op instanceof Promise) {
          results.push(await op);
        } else if (op && typeof op === 'object' && op.type === 'update') {
          const payment = payments.get(op.where.id);
          if (payment) Object.assign(payment, op.data);
          results.push(payment);
        } else if (op && typeof op === 'object' && op.type === 'create') {
          results.push({ id: 'audit_' + Math.random() });
        }
      }
      return results;
    },
  };

  // Helper to create a test payment
  function createPayment(id, status, amount = 99900) {
    payments.set(id, {
      id,
      companyId: 'comp_1',
      planType: 'GROWTH',
      amount,
      currency: 'INR',
      razorpayOrderId: 'order_' + id,
      razorpayPaymentId: 'pay_' + id,
      status,
      createdAt: new Date(),
    });
  }

  // Track Razorpay calls
  function getRazorpayRefundCallCount() {
    return razorpayRefundCallCount;
  }
  function resetRazorpayCallCount() {
    razorpayRefundCallCount = 0;
  }
  function simulateRazorpayRefund() {
    razorpayRefundCallCount++;
    return { id: 'refund_' + Date.now(), status: 'processed' };
  }

  const fakeModule = new Module(dbPath, null);
  fakeModule.exports = fakePrisma;
  fakeModule.loaded = true;
  require.cache[dbPath] = fakeModule;

  return { payments, createPayment, getRazorpayRefundCallCount, resetRazorpayCallCount, simulateRazorpayRefund, fakePrisma };
}

function freshBillingController() {
  const controllerPath = require.resolve('../billing.controller');
  delete require.cache[controllerPath];
  return require('../billing.controller');
}

test('two simultaneous refund attempts: exactly one wins and calls Razorpay', async () => {
  const helpers = installFakePrisma();
  helpers.createPayment('pay-1', 'PAID');
  
  // Mock the refundPayment utility
  const originalRazorpay = require('../../../utils/razorpay');
  const originalRefundPayment = originalRazorpay.refundPayment;
  
  let actualRazorpayCalls = 0;
  require('../../../utils/razorpay').refundPayment = async () => {
    actualRazorpayCalls++;
    helpers.simulateRazorpayRefund();
    return { id: 'refund_test', status: 'processed' };
  };

  const { issueRefund } = freshBillingController();

  // Create mock req/res for two concurrent requests
  const makeReq = () => ({
    params: { paymentId: 'pay-1' },
    admin: { adminId: 'admin_1' },
  });
  
  const res1 = { 
    _status: 200,
    _data: null,
    status: function(code) { this._status = code; return this; },
    json: function(data) { this._data = data; return this; }
  };
  const res2 = { 
    _status: 200,
    _data: null,
    status: function(code) { this._status = code; return this; },
    json: function(data) { this._data = data; return this; }
  };
  
  let next1Called = null, next2Called = null;
  const next1 = (err) => { next1Called = err; };
  const next2 = (err) => { next2Called = err; };

  // Execute both refunds concurrently
  await Promise.all([
    issueRefund(makeReq(), res1, next1),
    issueRefund(makeReq(), res2, next2),
  ]);

  // Verify: exactly one Razorpay call occurred
  assert.equal(actualRazorpayCalls, 1, 'Exactly one Razorpay refund call should occur under concurrent requests');
  
  // Verify: one request succeeded, the other got an idempotent response
  const results = [res1._data, res2._data];
  const successCount = results.filter(r => r && r.message && r.message.includes('Refund issued successfully')).length;
  const pendingOrRefundedCount = results.filter(r => 
    r && r.message && (r.message.includes('already being processed') || r.message.includes('already refunded'))
  ).length;
  
  assert.equal(successCount, 1, 'One request should succeed with refund issued');
  assert.ok(pendingOrRefundedCount >= 1, 'The other request should get an idempotent response');
  
  // Restore original
  originalRazorpay.refundPayment = originalRefundPayment;
});

test('REFUND_PENDING payment returns idempotent response, does not call Razorpay', async () => {
  const helpers = installFakePrisma();
  helpers.createPayment('pay-2', 'REFUND_PENDING');
  
  const originalRazorpay = require('../../../utils/razorpay');
  const originalRefundPayment = originalRazorpay.refundPayment;
  let actualRazorpayCalls = 0;
  require('../../../utils/razorpay').refundPayment = async () => {
    actualRazorpayCalls++;
    return { id: 'refund_test', status: 'processed' };
  };

  const { issueRefund } = freshBillingController();
  const req = { params: { paymentId: 'pay-2' }, admin: { adminId: 'admin_1' } };
  const res = { status: () => res, json: (data) => { res._data = data; return res; } };
  let nextCalled = null;
  const next = (err) => { nextCalled = err; };

  await issueRefund(req, res, next);

  assert.equal(actualRazorpayCalls, 0, 'Razorpay should not be called for REFUND_PENDING payment');
  assert.ok(res._data.message && res._data.message.includes('already being processed'), 'Should return idempotent message');
  assert.equal(nextCalled, null, 'Should not call next with error');
  
  originalRazorpay.refundPayment = originalRefundPayment;
});

test('REFUNDED payment returns idempotent response, does not call Razorpay', async () => {
  const helpers = installFakePrisma();
  helpers.createPayment('pay-3', 'REFUNDED');
  
  const originalRazorpay = require('../../../utils/razorpay');
  const originalRefundPayment = originalRazorpay.refundPayment;
  let actualRazorpayCalls = 0;
  require('../../../utils/razorpay').refundPayment = async () => {
    actualRazorpayCalls++;
    return { id: 'refund_test', status: 'processed' };
  };

  const { issueRefund } = freshBillingController();
  const req = { params: { paymentId: 'pay-3' }, admin: { adminId: 'admin_1' } };
  const res = { status: () => res, json: (data) => { res._data = data; return res; } };
  let nextCalled = null;
  const next = (err) => { nextCalled = err; };

  await issueRefund(req, res, next);

  assert.equal(actualRazorpayCalls, 0, 'Razorpay should not be called for REFUNDED payment');
  assert.ok(res._data.message && res._data.message.includes('already refunded'), 'Should return already refunded message');
  assert.equal(nextCalled, null, 'Should not call next with error');
  
  originalRazorpay.refundPayment = originalRefundPayment;
});

test('confirmed Razorpay error reverts to PAID state', async () => {
  const helpers = installFakePrisma();
  helpers.createPayment('pay-4', 'PAID');
  
  const originalRazorpay = require('../../../utils/razorpay');
  const originalRefundPayment = originalRazorpay.refundPayment;
  
  class RazorpayConfirmedError extends Error {
    constructor(message) {
      super(message);
      this.name = 'RazorpayConfirmedError';
      this.confirmed = true;
    }
  }
  
  require('../../../utils/razorpay').refundPayment = async () => {
    throw new RazorpayConfirmedError('Payment already refunded at Razorpay');
  };

  const { issueRefund } = freshBillingController();
  const req = { params: { paymentId: 'pay-4' }, admin: { adminId: 'admin_1' } };
  const res = { status: () => res, json: (data) => { res._data = data; return res; } };
  let nextCalled = null;
  const next = (err) => { nextCalled = err; };

  await issueRefund(req, res, next);

  assert.ok(nextCalled instanceof RazorpayConfirmedError, 'Should pass confirmed error to next');
  const payment = helpers.payments.get('pay-4');
  assert.equal(payment.status, 'PAID', 'Payment should be reverted to PAID after confirmed error');
  
  originalRazorpay.refundPayment = originalRefundPayment;
});

test('ambiguous Razorpay error leaves payment at REFUND_PENDING', async () => {
  const helpers = installFakePrisma();
  helpers.createPayment('pay-5', 'PAID');
  
  const originalRazorpay = require('../../../utils/razorpay');
  const originalRefundPayment = originalRazorpay.refundPayment;
  
  class RazorpayAmbiguousError extends Error {
    constructor(message) {
      super(message);
      this.name = 'RazorpayAmbiguousError';
      this.confirmed = false;
    }
  }
  
  require('../../../utils/razorpay').refundPayment = async () => {
    throw new RazorpayAmbiguousError('Razorpay timeout');
  };

  const { issueRefund } = freshBillingController();
  const req = { params: { paymentId: 'pay-5' }, admin: { adminId: 'admin_1' } };
  const res = { status: () => res, json: (data) => { res._data = data; return res; } };
  let nextCalled = null;
  const next = (err) => { nextCalled = err; };

  await issueRefund(req, res, next);

  assert.ok(nextCalled instanceof RazorpayAmbiguousError, 'Should pass ambiguous error to next');
  const payment = helpers.payments.get('pay-5');
  assert.equal(payment.status, 'REFUND_PENDING', 'Payment should remain at REFUND_PENDING after ambiguous error');
  
  originalRazorpay.refundPayment = originalRefundPayment;
});

test('retry after ambiguous outcome is idempotent', async () => {
  const helpers = installFakePrisma();
  helpers.createPayment('pay-6', 'REFUND_PENDING'); // State after ambiguous outcome
  
  const originalRazorpay = require('../../../utils/razorpay');
  const originalRefundPayment = originalRazorpay.refundPayment;
  let actualRazorpayCalls = 0;
  require('../../../utils/razorpay').refundPayment = async () => {
    actualRazorpayCalls++;
    return { id: 'refund_test', status: 'processed' };
  };

  const { issueRefund } = freshBillingController();
  const req = { params: { paymentId: 'pay-6' }, admin: { adminId: 'admin_1' } };
  const res = { status: () => res, json: (data) => { res._data = data; return res; } };
  let nextCalled = null;
  const next = (err) => { nextCalled = err; };

  await issueRefund(req, res, next);

  assert.equal(actualRazorpayCalls, 0, 'Retry should not call Razorpay again');
  assert.ok(res._data.message && res._data.message.includes('already being processed'), 'Should return idempotent message');
  
  originalRazorpay.refundPayment = originalRefundPayment;
});
