// =====================================================================
// GLOBAL ERROR HANDLER
// Express mein agar koi controller error throw kare (ya next(err) call
// kare), yeh middleware use pakad ke ek clean JSON response bhejta hai
// — taaki server crash na ho aur user ko readable error mile.
// =====================================================================
function errorHandler(err, req, res, next) {
  // req.requestId (see middleware/requestId.js) lets a user's bug
  // report be matched to this exact log line — without it, "I got an
  // error" is nearly unactionable against a busy production log.
  console.error(`[ERROR] [${req.requestId || 'no-request-id'}]`, err.message);

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Something went wrong on the server.',
    requestId: req.requestId,
  });
}

module.exports = errorHandler;
