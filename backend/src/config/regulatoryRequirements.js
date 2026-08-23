// =====================================================================
// REGULATORY CONFIG (DPDPA-related constants)
// Previously, the breach-reporting deadline (72 hours) was a bare
// magic number (`REPORT_DEADLINE_HOURS = 72`) inline inside
// breach.controller.js, with no source citation, version, or
// last-reviewed date — meaning nobody looking at the controller could
// tell whether that number was still current law, and any change to
// the rule (or extension to other jurisdictions/requirements) meant
// hunting through business-logic files for magic numbers.
//
// This file is a first, honest step toward the "maintainable
// regulatory content layer" called for in the audit — not a full
// jurisdiction/versioning engine (that's a real feature, not a
// find-and-replace). It centralizes the constants that exist today,
// attaches a citation and review date to each, and gives every
// consumer ONE place to update if/when the underlying rule changes.
//
// IMPORTANT: the values below are platform guidance derived from
// public DPDPA materials at the time this file was last reviewed —
// they are NOT a substitute for legal advice, and should be confirmed
// against current Indian data-protection law/rules before being
// treated as authoritative. See DISCLAIMER at the bottom.
// =====================================================================

const DPDPA = {
  // Data Protection Board breach-notification window.
  breachNotification: {
    deadlineHours: 72,
    source: 'Digital Personal Data Protection Act, 2023 (India) — breach notification requirement',
    lastReviewed: '2026-08-22', // update this date whenever the value below is re-confirmed
    disclaimer: 'Platform guidance only — confirm current deadline requirements with legal counsel before relying on this value for an actual incident response.',
  },
};

const DISCLAIMER =
  'SuRaksha surfaces regulatory deadlines and requirements as platform guidance to help you track obligations — ' +
  'it is not legal advice, and does not replace review by qualified counsel or an independent compliance audit. ' +
  'Regulations change; verify time-sensitive figures (like reporting deadlines) against the current law before acting on them.';

module.exports = { DPDPA, DISCLAIMER };
