export enum UserRole {
  ADMIN = 'admin',
  MANAGER = 'manager',
  EMPLOYEE = 'employee',
}

export enum LocationMethod {
  WIFI_ONLY = 'wifi_only',
  GPS_ONLY = 'gps_only',
  BOTH = 'both',
}

export enum AttendanceStatus {
  ON_TIME = 'on_time',
  LATE = 'late',
  EARLY_LEAVE = 'early_leave',
  ABSENT = 'absent',
}

export enum CheckMethod {
  WIFI = 'wifi',
  GPS = 'gps',
}

export enum LeaveType {
  ANNUAL = 'annual',
  SICK = 'sick',
  PERSONAL = 'personal',
  UNPAID = 'unpaid',
}

export enum LeaveStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum SpecialDayType {
  HOLIDAY = 'holiday',
  BRANCH_OFF = 'branch_off',
  EXTRA_WORK = 'extra_work',
}

export enum SpecialDayScope {
  SYSTEM = 'system',
  BRANCH = 'branch',
}

export enum StreakMode {
  CHILL_DAY = 'chill_day',
  ALL_HANDS = 'all_hands',
  BONUS_ROUND = 'bonus_round',
}

export enum NotificationType {
  CHECKIN_REMINDER = 'checkin_reminder',
  CHECKOUT_REMINDER = 'checkout_reminder',
  LATE_ALERT = 'late_alert',
  LEAVE_STATUS = 'leave_status',
  OVERTIME = 'overtime',
  STREAK_MILESTONE = 'streak_milestone',
  REPORT = 'report',
}

export enum NotificationChannel {
  PUSH = 'push',
  IN_APP = 'in_app',
  EMAIL = 'email',
  SLACK = 'slack',
  TELEGRAM = 'telegram',
}

export enum ReportPeriodType {
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

export enum ReportFormat {
  XLSX = 'xlsx',
  PDF = 'pdf',
  BOTH = 'both',
}

export enum ReportStatus {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed',
}

export enum DashboardBreakpoint {
  LG = 'lg',
  MD = 'md',
  SM = 'sm',
}

export enum DevicePlatform {
  IOS = 'ios',
  ANDROID = 'android',
}
