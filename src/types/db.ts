/**
 * Hand-maintained row types (mirror supabase/migrations). Once a Supabase project is linked you can
 * generate full types with `npm run db:types` and swap these for the generated ones.
 */
export type UserRole = "customer" | "owner" | "staff" | "admin";
export type OwnershipType = "company" | "external";
export type MotorcycleStatus = "available" | "reserved" | "rented" | "maintenance" | "inactive";
export type Transmission = "automatic" | "manual" | "semi_automatic";
export type MotorcycleCategory =
  | "scooter" | "sport" | "adventure" | "touring" | "naked" | "cruiser" | "trail" | "electric";
export type BookingStatus =
  | "pending" | "approved" | "rejected" | "confirmed" | "active" | "completed" | "cancelled" | "expired";
export type BookingPaymentStatus = "unpaid" | "partial" | "paid" | "refunded";
export type BookingSource = "online" | "offline_admin" | "offline_owner";
export type StaffPermission =
  | "bookings" | "fleet_register" | "maintenance" | "complaints" | "inspections" | "payments";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  staff_permissions: StaffPermission[];
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Motorcycle {
  id: string;
  owner_id: string | null;
  ownership_type: OwnershipType;
  brand: string;
  model: string;
  year: number;
  plate_number: string;
  category: MotorcycleCategory;
  engine_capacity: number;
  transmission: Transmission;
  color: string | null;
  mileage: number;
  description: string | null;
  features: string[];
  daily_price: number;
  weekly_price: number | null;
  monthly_price: number | null;
  deposit_amount: number;
  is_active: boolean;
  maintenance_mode: boolean;
  status: MotorcycleStatus;
  is_published: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface MotorcycleImage {
  id: string;
  motorcycle_id: string;
  storage_path: string;
  is_primary: boolean;
  sort_order: number;
}

export interface PublicMotorcycle {
  id: string;
  brand: string;
  model: string;
  year: number;
  category: MotorcycleCategory;
  engine_capacity: number;
  transmission: Transmission;
  color: string | null;
  description: string | null;
  features: string[];
  daily_price: number;
  weekly_price: number | null;
  monthly_price: number | null;
  deposit_amount: number;
  status: MotorcycleStatus;
  is_demo: boolean;
  primary_image: string | null;
  image_paths: string[];
}

export interface Booking {
  id: string;
  booking_reference: string;
  customer_id: string | null;
  motorcycle_id: string;
  source?: BookingSource;
  offline_customer_name?: string | null;
  offline_customer_phone?: string | null;
  start_date: string;
  end_date: string;
  pickup_location: string;
  return_location: string;
  rental_days: number;
  daily_rate: number;
  subtotal: number;
  deposit_amount: number;
  total_price: number;
  status: BookingStatus;
  payment_status: BookingPaymentStatus;
  customer_notes: string | null;
  admin_notes: string | null;
  cancellation_reason: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface BookingStatusHistory {
  id: string;
  old_status: BookingStatus | null;
  new_status: BookingStatus;
  notes: string | null;
  created_at: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export const MOTORCYCLE_CATEGORIES: MotorcycleCategory[] = [
  "scooter", "sport", "adventure", "touring", "naked", "cruiser", "trail", "electric",
];
export const TRANSMISSIONS: Transmission[] = ["automatic", "manual", "semi_automatic"];
export const STAFF_PERMISSIONS: StaffPermission[] = [
  "bookings", "fleet_register", "maintenance", "complaints", "inspections", "payments",
];

export type ServiceType =
  | "oil_change" | "tire_change" | "brake_service" | "battery_replacement"
  | "engine_service" | "full_service" | "general_repair" | "other";

export type ComplaintCategory =
  | "mechanical" | "safety" | "cleanliness" | "damage" | "billing" | "service" | "other";

export type ComplaintSeverity = "low" | "medium" | "high" | "critical";
export type ComplaintStatus = "open" | "in_progress" | "resolved" | "closed";
export type InspectionType = "before_rental" | "after_rental" | "routine";
export type PaymentMethod = "cash" | "bank_transfer" | "online";
export type PaymentStatus = "pending" | "awaiting_review" | "paid" | "failed" | "rejected" | "cancelled";

export const SERVICE_TYPES: ServiceType[] = [
  "oil_change", "tire_change", "brake_service", "battery_replacement",
  "engine_service", "full_service", "general_repair", "other",
];
export const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  "mechanical", "safety", "cleanliness", "damage", "billing", "service", "other",
];
export const COMPLAINT_SEVERITIES: ComplaintSeverity[] = ["low", "medium", "high", "critical"];
export const COMPLAINT_STATUSES: ComplaintStatus[] = ["open", "in_progress", "resolved", "closed"];
export const INSPECTION_TYPES: InspectionType[] = ["before_rental", "after_rental", "routine"];

export interface ServiceRecord {
  id: string;
  motorcycle_id: string;
  service_type: ServiceType;
  description: string | null;
  service_date: string;
  mileage: number | null;
  cost: number;
  service_provider: string | null;
  next_service_date: string | null;
  next_service_mileage: number | null;
  complaint_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Complaint {
  id: string;
  motorcycle_id: string;
  booking_id: string | null;
  customer_id: string;
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  description: string;
  status: ComplaintStatus;
  resolution_notes: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
}

export interface Inspection {
  id: string;
  motorcycle_id: string;
  booking_id: string | null;
  inspection_type: InspectionType;
  mileage: number | null;
  fuel_level: number | null;
  condition_notes: string | null;
  existing_damage: string | null;
  performed_by: string | null;
  created_at: string;
}

export interface Attachment {
  id: string;
  related_type: "booking" | "payment" | "complaint" | "inspection" | "service_record" | "motorcycle";
  related_id: string;
  bucket: string;
  file_url: string;
  file_type: string;
  label: string | null;
  owner_visible: boolean;
  uploaded_by: string | null;
  created_at: string;
}

export interface OwnerAgreement {
  id: string;
  owner_id: string;
  commission_type: "percentage" | "fixed_per_booking";
  commission_value: number;
  agreement_start: string;
  agreement_end: string | null;
  status: "draft" | "active" | "ended";
  notes: string | null;
  created_at: string;
}

export interface OwnerPayout {
  id: string;
  owner_id: string;
  booking_id: string;
  gross_revenue: number;
  commission_amount: number;
  owner_amount: number;
  payout_status: "pending" | "paid" | "cancelled";
  paid_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface OwnerRental {
  id: string;
  booking_reference: string;
  motorcycle_id: string;
  owner_id: string;
  source: BookingSource;
  customer_first_name: string;
  start_date: string;
  end_date: string;
  rental_days: number;
  status: BookingStatus;
  payment_status?: BookingPaymentStatus;
  gross_revenue: number;
  est_commission: number;
  est_owner_amount: number;
  created_at: string;
}

