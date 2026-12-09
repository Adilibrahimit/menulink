// Shape of get_public_menu(slug) — generated server-side, consumed by the
// customer PWA at /m/[slug]. Mirrors the RPC's jsonb output exactly.

export type PublicRestaurant = {
  id: string;
  slug: string;
  name: string;
  whatsapp_phone: string;
  currency: string;
  timezone: string;
  address_ar: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  contact_email: string | null;
  instagram_handle: string | null;
  tiktok_handle: string | null;
  // string | string[] per day — a day can have split shifts. See lib/hours.ts.
  hours_json: Record<string, string | string[] | null> | null;
  logo_url: string | null;
  cover_image_url: string | null;
  tagline_ar: string | null;
  primary_color: string;
  background_color: string;
  display_only_mode?: boolean;
  // Google Maps review link (set only for tenants on the google_review addon).
  // When present, the menu shows a "rate us on Google" banner. Added in 0075.
  google_review_url?: string | null;
};

export type PublicVariant = {
  key: string;
  label: string;
  price: number;
  sort: number;
  calories_kcal: number | null;
};

export type AllergenKey =
  | "gluten" | "dairy" | "eggs" | "fish" | "shellfish"
  | "peanuts" | "tree_nuts" | "soy" | "sesame" | "celery"
  | "mustard" | "sulfites" | "lupin" | "mollusks";

export type PublicModifierOption = {
  label: string;
  priceDelta: number;
};

export type PublicModifierGroup = {
  key: string;
  label: string;
  type: "single" | "multi";
  required: boolean;
  max: number;
  defaultOption?: string;
  options: PublicModifierOption[];
};

export type PublicModifierConfig = {
  groups: PublicModifierGroup[];
  notesEnabled: boolean;
  notesMaxLength: number;
  notesPlaceholder: string;
};

// menu_items.nutrition_json (0091): figures a menu prints as text — a calorie RANGE ("200–240") that the integer
// calories_kcal cannot hold, plus facts as [key, value, unit?] e.g. ["carbs","28–32","g"], ["burn","2 h 25 min"].
export type PublicNutrition = {
  kcal?: string | null;
  facts?: Array<[string, string, string?]>;
};

export type PublicMenuItem = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string | null;
  description_ar: string | null;
  // Not in get_public_menu until migration 0089 — optional so older payloads still type-check.
  description_en?: string | null;
  image_url: string | null;
  sort: number;
  is_chicken: boolean;
  badges: Array<{ type: string; label: string; emoji?: string }> | null;
  calories_kcal: number | null;
  // Not in get_public_menu until migration 0091 — optional so older payloads still type-check.
  nutrition?: PublicNutrition | null;
  sodium_mg: number | null;
  caffeine_mg: number | null;
  allergens: AllergenKey[] | null;
  modifiers: PublicModifierConfig | null;
  variants: PublicVariant[];
};

export type PublicCategory = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string | null;
  emoji: string | null;
  info_ar: string | null;
  sort: number;
  items: PublicMenuItem[];
};

export type PublicBranch = {
  id: string;
  name_ar: string;
  name_en: string | null;
  slug: string;
  whatsapp: string | null;
  address_ar: string | null;
  lat: number | null;
  lng: number | null;
  /** NULL = inherit the restaurant's hours. See lib/hours.ts. */
  hours_json: Record<string, string | string[] | null> | null;
  timezone: string | null;
  supports_delivery: boolean;
  supports_pickup: boolean;
  supports_dine_in: boolean;
  supports_car: boolean;
  is_default: boolean;
};

export type PublicMenu = {
  restaurant: PublicRestaurant;
  categories: PublicCategory[];
};

export type CartLineModifier = {
  groupKey: string;
  groupLabel: string;
  selected: string[];
  priceDelta: number;
};

export type CartLine = {
  lineId: string;
  itemId: string;
  itemSlug: string;
  itemName: string;
  variantKey: string;
  variantLabel: string | null;
  price: number;
  qty: number;
  imageUrl: string | null;
  modifiers?: CartLineModifier[];
  itemNote?: string;
};

export type OrderType = "delivery" | "pickup" | "dine_in" | "car";
