export type IconName =
  | "dashboard"
  | "hotel"
  | "calendar"
  | "globe"
  | "clipboard"
  | "card"
  | "users"
  | "chart"
  | "settings"
  | "palette";

export type NavigationItem = {
  label: string;
  href: string;
  resource: string;
};

export type NavigationGroup = {
  id: string;
  label: string;
  icon: IconName;
  items: readonly NavigationItem[];
};

export const navigationGroups = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: "dashboard",
    items: [{ label: "Overview Dashboard", href: "/dashboard", resource: "dashboard" }],
  },
  {
    id: "hotel-management",
    label: "Hotel Management",
    icon: "hotel",
    items: [
      {
        label: "Hotels / Organisations",
        href: "/dashboard/hotels-organisations",
        resource: "hotels",
      },
      { label: "Room Categories", href: "/dashboard/room-categories", resource: "room_categories" },
      { label: "Room Pricing", href: "/dashboard/room-pricing", resource: "room_pricing" },
      { label: "Room Inventory", href: "/dashboard/room-inventory", resource: "room_inventory" },
      {
        label: "Room Availability",
        href: "/dashboard/room-availability",
        resource: "room_availability",
      },
      {
        label: "Room Assets & Amenities",
        href: "/dashboard/room-assets-amenities",
        resource: "room_assets_amenities",
      },
      // {
      //   label: "Service Manager Assignments",
      //   href: "/dashboard/service-manager-assignments",
      //   resource: "service_manager_assignments",
      // },
      {
        label: "Employee Management",
        href: "/dashboard/employee-management",
        resource: "employee_management",
      },
    ],
  },
  {
    id: "reservations",
    label: "Reservations",
    icon: "calendar",
    items: [
      {
        label: "All Reservations",
        href: "/dashboard/all-reservations",
        resource: "all_reservations",
      },
      {
        label: "Availability Calendar",
        href: "/dashboard/availability-calendar",
        resource: "availability_calendar",
      },
      { label: "Walk-In Booking", href: "/dashboard/walk-in-booking", resource: "walk_in_booking" },
      {
        label: "Guest Management",
        href: "/dashboard/guest-management",
        resource: "guest_management",
      },
      { label: "Check-Ins", href: "/dashboard/check-ins", resource: "check_ins" },
      { label: "Checkouts", href: "/dashboard/checkouts", resource: "checkouts" },
      { label: "Stay Extensions", href: "/dashboard/stay-extensions", resource: "stay_extensions" },
    ],
  },
  {
    id: "channel-partners",
    label: "Channel Partners / OTA",
    icon: "globe",
    items: [
      {
        label: "Channel Connections",
        href: "/dashboard/channel-connections",
        resource: "channel_connections",
      },
      {
        label: "OTA Reservations",
        href: "/dashboard/ota-reservations",
        resource: "ota_reservations",
      },
      {
        label: "Room & Rate Mapping",
        href: "/dashboard/room-rate-mapping",
        resource: "room_rate_mapping",
      },
      {
        label: "Availability Synchronisation",
        href: "/dashboard/availability-sync",
        resource: "availability_sync",
      },
      {
        label: "Synchronisation Monitor",
        href: "/dashboard/sync-monitor",
        resource: "sync_monitor",
      },
    ],
  },
  {
    id: "room-operations",
    label: "Room Operations",
    icon: "clipboard",
    items: [
      {
        label: "Room Inspections",
        href: "/dashboard/room-inspections",
        resource: "room_inspections",
      },
      {
        label: "Asset Checklists",
        href: "/dashboard/asset-checklists",
        resource: "asset_checklists",
      },
      {
        label: "Amenity Checklists",
        href: "/dashboard/amenity-checklists",
        resource: "amenity_checklists",
      },
      { label: "Room Readiness", href: "/dashboard/room-readiness", resource: "room_readiness" },
      {
        label: "Miscellaneous Charges",
        href: "/dashboard/misc-charges",
        resource: "misc_charges",
      },
    ],
  },
  {
    id: "payments",
    label: "Payments & Billing",
    icon: "card",
    items: [
      {
        label: "Payment Transactions",
        href: "/dashboard/payment-transactions",
        resource: "payment_transactions",
      },
      { label: "EDC Payments", href: "/dashboard/edc-payments", resource: "edc_payments" },
      {
        label: "Cash Collections",
        href: "/dashboard/cash-collections",
        resource: "cash_collections",
      },
      { label: "Invoices", href: "/dashboard/invoices", resource: "invoices" },
      // {
      //   label: "Outstanding Payments",
      //   href: "/dashboard/outstanding-payments",
      //   resource: "outstanding_payments",
      // },
    ],
  },
  {
    id: "users-access",
    label: "Users & Access",
    icon: "users",
    items: [
      { label: "All Users", href: "/dashboard/all-users", resource: "users" },
      { label: "Roles & Permissions", href: "/dashboard/roles-permissions", resource: "roles" },
    ],
  },
  {
    id: "reports",
    label: "Reports & Analytics",
    icon: "chart",
    items: [
      {
        label: "Reservation Reports",
        href: "/dashboard/reservation-reports",
        resource: "reservation_reports",
      },
      {
        label: "Occupancy Reports",
        href: "/dashboard/occupancy-reports",
        resource: "occupancy_reports",
      },
      { label: "Revenue Reports", href: "/dashboard/revenue-reports", resource: "revenue_reports" },
      { label: "Payment Reports", href: "/dashboard/payment-reports", resource: "payment_reports" },
      { label: "GST Reports", href: "/dashboard/gst-reports", resource: "gst_reports" },
      { label: "OTA Reports", href: "/dashboard/ota-reports", resource: "ota_reports" },
      {
        label: "Inspection Reports",
        href: "/dashboard/inspection-reports",
        resource: "inspection_reports",
      },
    ],
  },
] as const satisfies readonly NavigationGroup[];

export const standaloneNavigationItems = [
  {
    label: "Branding",
    href: "/dashboard/branding",
    resource: "branding",
    icon: "palette",
  },
] as const;

export const settingsNavigationGroup = {
  id: "settings",
  label: "Settings",
  icon: "settings",
  items: [
    // { label: "Hotel Settings", href: "/dashboard/hotel-settings", resource: "hotel_settings" },
    // {
    //   label: "Payment Configuration",
    //   href: "/dashboard/payment-config",
    //   resource: "payment_config",
    // },
    {
      label: "GST & Invoice Settings",
      href: "/dashboard/gst-config",
      resource: "gst_config",
    },
    // {
    //   label: "Invoice Settings",
    //   href: "/dashboard/invoice-settings",
    //   resource: "invoice_settings",
    // },
    {
      label: "Dropdown Settings",
      href: "/dashboard/dropdown-settings",
      resource: "dropdown_settings",
    },
    { label: "Audit Logs", href: "/dashboard/audit-logs", resource: "audit_logs" },
  ],
} as const satisfies NavigationGroup;
