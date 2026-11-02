import { AttendanceCorrection } from './attendance-correction.model.js';
import { Attendance } from './attendance.model.js';
import { AuditLog } from './audit-log.model.js';
import { Enrollment } from './enrollment.model.js';
import { Group } from './group.model.js';
import { Invoice } from './invoice.model.js';
import { CreditTransaction } from './lesson-credit-transaction.model.js';
import { Session } from './lesson-session.model.js';
import { Notification } from './notification.model.js';
import { PaymentReversal } from './payment-reversal.model.js';
import { Payment } from './payment.model.js';
import { Student } from './student.model.js';
import { SubscriptionPlan } from './subscription-plan.model.js';
import { Subscription } from './subscription.model.js';
import { AppSettings } from './teacher-settings.model.js';
import { User } from './user.model.js';

export {
    AppSettings,
    Attendance,
    AttendanceCorrection,
    AuditLog,
    CreditTransaction,
    Enrollment,
    Group,
    Invoice,
    Notification,
    Payment,
    PaymentReversal,
    Session,
    Student,
    Subscription,
    SubscriptionPlan,
    User,
};
export const models =
{
    User,
    Student,
    Group,
    Enrollment,
    SubscriptionPlan,
    Subscription,
    Session,
    Attendance,
    CreditTransaction,
    Invoice,
    Payment,
    PaymentReversal,
    AttendanceCorrection,
    Notification,
    AuditLog,
    AppSettings,
};
