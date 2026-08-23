// =====================================================================
// TEAM MANAGEMENT ROUTES — Base path: /api/user/team
// =====================================================================
const express = require('express');
const router = express.Router();
const { listTeam, inviteStaff, removeStaff } = require('../../controllers/user/team.controller');

router.get('/', listTeam);              // GET    /api/user/team
router.post('/invite', inviteStaff);    // POST   /api/user/team/invite
router.delete('/:userId', removeStaff); // DELETE /api/user/team/:userId

module.exports = router;
