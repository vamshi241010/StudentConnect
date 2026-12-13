import { Router } from 'express';
import { requireAuth, requirePasswordReady, requireRole } from '../middleware/auth.js';
import { changePassword, demoSwitchRole, getDemoAccounts, login, me } from '../controllers/authController.js';
import {
    acceptRequest,
    acceptSubTask,
    completeSubTask,
    coordinatorBlockAction,
    coordinatorCallAction,
    coordinatorMeetAction,
    coordinatorResolveAction,
    coordinatorReturnAction,
    coordinatorTransferAction,
    createCaseSubTask,
    createHonourRequest,
    createStudent,
    createTicket,
    getCategoryRequests,
    getCoordinatorOverview,
    getLabs,
    getMyCases,
    getMyHonour,
    getMyHonourRequests,
    getMyTickets,
    getResources,
    getStudentOverview,
    getTicketDetail,
    getTicketFeedback,
    getTicketMessages,
    listStudents,
    postTicketMessage,
    rateResolvedTicket,
    reportTicketConversation,
    respondSubTaskConsent,
    softDeleteStudent,
    submitStudentAppeal,
    submitWellBeingCheckIn,
    updateCoordinatorDutyStatus,
    updateStudent,
} from '../controllers/ticketsController.js';
import {
    acceptUrgentAlert,
    createUrgent,
    getIncomingUrgentAlerts,
    getUrgentStatus,
    listHelplines,
    markFalseUrgentAlert,
    passUrgentAlert,
} from '../controllers/urgentController.js';
import {
    adminAssignUrgentAlert,
    createCoordinator,
    decideAppeal,
    decideHonourRequest,
    deleteAdminNotification,
    deleteCoordinator,
    getAdminAuditLogs,
    getAdminDepartments,
    getAdminHonourRequests,
    getAdminImpact,
    getAdminNotificationManagerData,
    getAdminOverview,
    getAdminSettings,
    getAdminUrgentAlerts,
    getNotifications,
    listCoordinators,
    markNotificationRead,
    postAdminNotification,
    reassignTicket,
    updateAdminSettings,
    updateCoordinator,
    updateHelpline,
} from '../controllers/adminController.js';

const router = Router();

// Public Auth (NO signup route)
router.post('/auth/login', login);
router.get('/auth/demo-accounts', getDemoAccounts);
router.post('/auth/demo-switch', demoSwitchRole);

// Authenticated Auth & Password Change
router.get('/auth/me', requireAuth, me);
router.post('/auth/change-password', requireAuth, changePassword);

// Helplines & Resources
router.get('/helplines', requireAuth, listHelplines);
router.get('/resources', requireAuth, requirePasswordReady, getResources);

// Notifications (available once password-ready)
router.get('/notifications', requireAuth, requirePasswordReady, getNotifications);
router.patch('/notifications/:id/read', requireAuth, requirePasswordReady, markNotificationRead);

// ======================================================
// STUDENT ROUTES
// ======================================================
router.get('/student/overview', requireAuth, requirePasswordReady, requireRole('student'), getStudentOverview);
router.post('/tickets', requireAuth, requirePasswordReady, requireRole('student'), createTicket);
router.get('/tickets/mine', requireAuth, requirePasswordReady, requireRole('student'), getMyTickets);
router.get('/tickets/:id', requireAuth, requirePasswordReady, getTicketDetail);
router.get('/tickets/:id/feedback', requireAuth, requirePasswordReady, getTicketFeedback);
router.get('/tickets/:id/messages', requireAuth, requirePasswordReady, getTicketMessages);
router.post('/tickets/:id/messages', requireAuth, requirePasswordReady, postTicketMessage);
router.post('/tickets/:id/report-chat', requireAuth, requirePasswordReady, requireRole('student'), reportTicketConversation);
router.post('/tickets/:id/subtasks/:subTaskId/consent', requireAuth, requirePasswordReady, requireRole('student'), respondSubTaskConsent);
router.post('/tickets/:id/checkin', requireAuth, requirePasswordReady, requireRole('student'), submitWellBeingCheckIn);
router.post('/tickets/:id/rate', requireAuth, requirePasswordReady, requireRole('student'), rateResolvedTicket);
router.get('/students/me/honour', requireAuth, requirePasswordReady, requireRole('student'), getMyHonour);
router.post('/students/me/appeals', requireAuth, requirePasswordReady, requireRole('student'), submitStudentAppeal);

// ======================================================
// URGENT REMINDER ROUTES
// ======================================================
router.post('/urgent', requireAuth, requirePasswordReady, requireRole('student'), createUrgent);
router.get('/urgent/incoming', requireAuth, requirePasswordReady, requireRole('coordinator'), getIncomingUrgentAlerts);
router.get('/urgent/:id/status', requireAuth, requirePasswordReady, getUrgentStatus);
router.post('/urgent/:id/accept', requireAuth, requirePasswordReady, requireRole('coordinator'), acceptUrgentAlert);
router.post('/urgent/:id/pass', requireAuth, requirePasswordReady, requireRole('coordinator'), passUrgentAlert);
router.post('/urgent/:id/false-alert', requireAuth, requirePasswordReady, requireRole('coordinator'), markFalseUrgentAlert);

// ======================================================
// COORDINATOR ROUTES
// ======================================================
router.patch('/coordinator/duty-status', requireAuth, requirePasswordReady, requireRole('coordinator'), updateCoordinatorDutyStatus);
router.get('/coordinator/overview', requireAuth, requirePasswordReady, requireRole('coordinator'), getCoordinatorOverview);
router.get('/requests', requireAuth, requirePasswordReady, requireRole('coordinator'), getCategoryRequests);
router.post('/requests/:id/accept', requireAuth, requirePasswordReady, requireRole('coordinator'), acceptRequest);
router.get('/my-cases', requireAuth, requirePasswordReady, requireRole('coordinator'), getMyCases);
router.post('/cases/:id/chat', requireAuth, requirePasswordReady, requireRole('coordinator'), postTicketMessage);
router.post('/cases/:id/call', requireAuth, requirePasswordReady, requireRole('coordinator'), coordinatorCallAction);
router.post('/cases/:id/meet', requireAuth, requirePasswordReady, requireRole('coordinator'), coordinatorMeetAction);
router.post('/cases/:id/block', requireAuth, requirePasswordReady, requireRole('coordinator'), coordinatorBlockAction);
router.post('/cases/:id/return', requireAuth, requirePasswordReady, requireRole('coordinator'), coordinatorReturnAction);
router.post('/cases/:id/transfer', requireAuth, requirePasswordReady, requireRole('coordinator'), coordinatorTransferAction);
router.post('/cases/:id/subtasks', requireAuth, requirePasswordReady, requireRole('coordinator'), createCaseSubTask);
router.post('/cases/:id/resolve', requireAuth, requirePasswordReady, requireRole('coordinator'), coordinatorResolveAction);
router.post('/subtasks/:subTaskId/accept', requireAuth, requirePasswordReady, requireRole('coordinator'), acceptSubTask);
router.post('/subtasks/:subTaskId/complete', requireAuth, requirePasswordReady, requireRole('coordinator'), completeSubTask);
router.get('/labs', requireAuth, requirePasswordReady, requireRole('coordinator'), getLabs);
router.post('/honour-requests', requireAuth, requirePasswordReady, requireRole('coordinator'), createHonourRequest);
router.get('/honour-requests/mine', requireAuth, requirePasswordReady, requireRole('coordinator'), getMyHonourRequests);
router.get('/students', requireAuth, requirePasswordReady, requireRole('coordinator'), listStudents);
router.post('/students', requireAuth, requirePasswordReady, requireRole('coordinator'), createStudent);
router.put('/students/:id', requireAuth, requirePasswordReady, requireRole('coordinator'), updateStudent);
router.delete('/students/:id', requireAuth, requirePasswordReady, requireRole('coordinator'), softDeleteStudent);

// ======================================================
// ADMIN ROUTES (ONE ADMIN ONLY)
// ======================================================
router.get('/admin/overview', requireAuth, requirePasswordReady, requireRole('admin'), getAdminOverview);
router.get('/admin/departments', requireAuth, requirePasswordReady, requireRole('admin'), getAdminDepartments);
router.get('/admin/honour-requests', requireAuth, requirePasswordReady, requireRole('admin'), getAdminHonourRequests);
router.patch('/admin/honour-requests/:id', requireAuth, requirePasswordReady, requireRole('admin'), decideHonourRequest);
router.patch('/admin/appeals/:id', requireAuth, requirePasswordReady, requireRole('admin'), decideAppeal);
router.get('/admin/coordinators', requireAuth, requirePasswordReady, requireRole('admin'), listCoordinators);
router.post('/admin/coordinators', requireAuth, requirePasswordReady, requireRole('admin'), createCoordinator);
router.put('/admin/coordinators/:id', requireAuth, requirePasswordReady, requireRole('admin'), updateCoordinator);
router.delete('/admin/coordinators/:id', requireAuth, requirePasswordReady, requireRole('admin'), deleteCoordinator);
router.post('/admin/tickets/:id/reassign', requireAuth, requirePasswordReady, requireRole('admin'), reassignTicket);
router.get('/admin/urgent-alerts', requireAuth, requirePasswordReady, requireRole('admin'), getAdminUrgentAlerts);
router.post('/admin/urgent-alerts/:id/assign', requireAuth, requirePasswordReady, requireRole('admin'), adminAssignUrgentAlert);
router.put('/admin/helplines/:id', requireAuth, requirePasswordReady, requireRole('admin'), updateHelpline);
router.get('/admin/settings', requireAuth, requirePasswordReady, requireRole('admin'), getAdminSettings);
router.put('/admin/settings', requireAuth, requirePasswordReady, requireRole('admin'), updateAdminSettings);
router.get('/admin/audit-logs', requireAuth, requirePasswordReady, requireRole('admin'), getAdminAuditLogs);
router.get('/admin/impact', requireAuth, requirePasswordReady, requireRole('admin'), getAdminImpact);
router.get('/admin/notifications', requireAuth, requirePasswordReady, requireRole('admin'), getAdminNotificationManagerData);
router.post('/admin/notifications', requireAuth, requirePasswordReady, requireRole('admin'), postAdminNotification);
router.delete('/admin/notifications/:id', requireAuth, requirePasswordReady, requireRole('admin'), deleteAdminNotification);

export default router;
