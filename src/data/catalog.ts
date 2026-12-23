// Seed taxonomy: categories -> brands -> item names (newest models first).
// This only seeds the starting catalog — admins can add/edit/delete entries
// from the Category manager at runtime (see store/catalogStore.ts).

export interface SeedItemName {
  category: string;
  brand: string;
  name: string;
}

export const SEED_CATEGORIES = [
  'Phones',
  'Laptops',
  'iPad',
  'Headphones',
  'PlayStation',
  'Audio & Music Equipment',
  'iWatch',
  'Accessories',
  'Other',
] as const;

export const SEED_BRANDS: Record<string, string[]> = {
  Phones: ['iPhone', 'Samsung', 'Google Pixel', 'Tecno', 'Infinix'],
  Laptops: ['MacBook', 'Dell', 'HP', 'Lenovo', 'Asus'],
  iPad: ['Apple'],
  Headphones: ['Apple', 'JBL', 'Sony', 'Beats'],
  PlayStation: ['Sony'],
  'Audio & Music Equipment': ['JBL', 'Sony', 'Marshall'],
  iWatch: ['Apple'],
  Accessories: ['Apple', 'Sony', 'Generic'],
  Other: ['Generic'],
};

const STORAGE_PHONE = ['1TB', '512GB', '256GB', '128GB'];
const STORAGE_LAPTOP = ['2TB', '1TB', '512GB', '256GB'];

function withStorage(models: string[], storages: string[]): string[] {
  const out: string[] = [];
  for (const model of models) {
    for (const s of storages) out.push(`${model} ${s}`);
  }
  return out;
}

const IPHONE_MODELS = [
  'iPhone Duo',
  'iPhone 18 Pro Max',
  'iPhone 18 Pro',
  'iPhone 18',
  'iPhone 17 Pro Max',
  'iPhone 17 Pro',
  'iPhone 17',
  'iPhone 16 Pro Max',
  'iPhone 16 Pro',
  'iPhone 16 Plus',
  'iPhone 16',
  'iPhone 15 Pro Max',
  'iPhone 15 Pro',
  'iPhone 15 Plus',
  'iPhone 15',
  'iPhone 14 Pro Max',
  'iPhone 14',
  'iPhone 13 Pro Max',
  'iPhone 13',
  'iPhone 12',
  'iPhone 11',
];

const SAMSUNG_MODELS = [
  'Samsung Galaxy S26 Ultra',
  'Samsung Galaxy S26+',
  'Samsung Galaxy S26',
  'Samsung Galaxy Z Fold 7',
  'Samsung Galaxy Z Flip 7',
  'Samsung Galaxy S25 Ultra',
  'Samsung Galaxy S25+',
  'Samsung Galaxy S25',
  'Samsung Galaxy Z Fold 6',
  'Samsung Galaxy Z Flip 6',
  'Samsung Galaxy S24 Ultra',
  'Samsung Galaxy S24+',
  'Samsung Galaxy S24',
  'Samsung Galaxy S23 Ultra',
  'Samsung Galaxy A56',
  'Samsung Galaxy A36',
];

const PIXEL_MODELS = [
  'Pixel 10 Pro XL',
  'Pixel 10 Pro',
  'Pixel 10',
  'Pixel 9 Pro XL',
  'Pixel 9 Pro',
  'Pixel 9',
  'Pixel 8 Pro',
  'Pixel 8',
  'Pixel 7a',
];
const TECNO_MODELS = ['Camon 40 Pro', 'Camon 30 Pro', 'Camon 20 Premier', 'Spark 30 Pro', 'Phantom V Fold 2'];
const INFINIX_MODELS = ['Zero 50', 'Zero 30', 'Note 50 Pro', 'Note 40 Pro', 'Hot 50i'];

const MACBOOK_MODELS = [
  'MacBook Pro 16" M5',
  'MacBook Pro 14" M5',
  'MacBook Air 15" M4',
  'MacBook Air 13" M4',
  'MacBook Pro 16" M4',
  'MacBook Pro 14" M4',
  'MacBook Air 15" M3',
  'MacBook Air 13" M3',
  'MacBook Pro 16" M3',
  'MacBook Pro 14" M2',
  'MacBook Air 13" M2',
  'MacBook Air M1',
  'MacBook Pro 13" M1',
];

const DELL_MODELS = ['XPS 14', 'XPS 13 Plus', 'XPS 15', 'Inspiron 15 3520', 'Latitude 7450', 'Precision 5680'];
const HP_MODELS = ['OmniBook Ultra 14', 'Spectre x360 14', 'Pavilion 15', 'EliteBook 840 G11', 'Envy 13'];
const LENOVO_MODELS = ['ThinkPad X1 Carbon Gen 13', 'ThinkPad X1 Carbon Gen 12', 'Legion 5 Pro', 'IdeaPad Slim 5', 'Yoga 9i'];
const ASUS_MODELS = ['Zenbook S 14', 'ZenBook 14 OLED', 'ROG Strix G16', 'VivoBook S 15', 'TUF Gaming A15'];

const IPAD_MODELS = [
  'iPad Pro 13" M5',
  'iPad Pro 11" M5',
  'iPad Pro 13" M4',
  'iPad Pro 11" M4',
  'iPad Air 13" M3',
  'iPad Air 11" M3',
  'iPad Air 13" M2',
  'iPad Air 11" M2',
  'iPad 11th Gen',
  'iPad mini 7',
];

const APPLE_HEADPHONES = ['AirPods Pro 3', 'AirPods Max 2', 'AirPods Pro 2', 'AirPods 4', 'AirPods Max', 'AirPods 3'];
const JBL_HEADPHONES = ['JBL Tour One M3', 'JBL Tune 770NC', 'JBL Live 770NC', 'JBL Endurance Peak 3', 'JBL Tune 510BT'];
const SONY_HEADPHONES = ['Sony WH-1000XM6', 'Sony WH-1000XM5', 'Sony WF-1000XM5', 'Sony WH-CH520'];
const BEATS_HEADPHONES = ['Beats Studio Pro', 'Beats Solo 4', 'Beats Fit Pro', 'Beats Flex'];

const PS_MODELS = ['PS5 Pro', 'PS5 Slim Disc Edition', 'PS5 Slim Digital Edition', 'PS5 Standard', 'PS4 Pro', 'PS4 Slim'];

const JBL_AUDIO = ['JBL PartyBox 320', 'JBL PartyBox 310', 'JBL Xtreme 4', 'JBL Xtreme 3', 'JBL Charge 6', 'JBL Flip 7', 'JBL Clip 5', 'JBL Go 4'];
const SONY_AUDIO = ['Sony SRS-XG500', 'Sony SRS-XB100', 'Sony SRS-XB13'];
const MARSHALL_AUDIO = ['Marshall Middleton', 'Marshall Stanmore III', 'Marshall Emberton III', 'Marshall Willen'];

const APPLE_WATCH = [
  'Apple Watch Ultra 3',
  'Apple Watch Series 11',
  'Apple Watch SE 3',
  'Apple Watch Ultra 2',
  'Apple Watch Series 10',
  'Apple Watch SE (2nd Gen)',
  'Apple Watch Series 9',
  'Apple Watch Series 8',
];

const APPLE_ACCESSORIES = ['Apple Pencil Pro', 'MagSafe Charger', 'Apple 20W USB-C Adapter', 'Smart Folio Keyboard'];
const SONY_ACCESSORIES = ['DualSense Edge Controller', 'PS5 DualSense Controller', 'Pulse 3D Headset'];
const GENERIC_ACCESSORIES = ['Laptop Sleeve 15"', 'Phone Case (Clear)', 'Tempered Glass Screen Protector', '20,000mAh Power Bank', 'Type-C Fast Charger'];

export const SEED_ITEM_NAMES: SeedItemName[] = [
  ...withStorage(IPHONE_MODELS, STORAGE_PHONE).map((name) => ({ category: 'Phones', brand: 'iPhone', name })),
  ...withStorage(SAMSUNG_MODELS, STORAGE_PHONE).map((name) => ({ category: 'Phones', brand: 'Samsung', name })),
  ...withStorage(PIXEL_MODELS, STORAGE_PHONE).map((name) => ({ category: 'Phones', brand: 'Google Pixel', name })),
  ...TECNO_MODELS.map((name) => ({ category: 'Phones', brand: 'Tecno', name })),
  ...INFINIX_MODELS.map((name) => ({ category: 'Phones', brand: 'Infinix', name })),

  ...withStorage(MACBOOK_MODELS, STORAGE_LAPTOP).map((name) => ({ category: 'Laptops', brand: 'MacBook', name })),
  ...DELL_MODELS.map((name) => ({ category: 'Laptops', brand: 'Dell', name })),
  ...HP_MODELS.map((name) => ({ category: 'Laptops', brand: 'HP', name })),
  ...LENOVO_MODELS.map((name) => ({ category: 'Laptops', brand: 'Lenovo', name })),
  ...ASUS_MODELS.map((name) => ({ category: 'Laptops', brand: 'Asus', name })),

  ...withStorage(IPAD_MODELS, STORAGE_PHONE).map((name) => ({ category: 'iPad', brand: 'Apple', name })),

  ...APPLE_HEADPHONES.map((name) => ({ category: 'Headphones', brand: 'Apple', name })),
  ...JBL_HEADPHONES.map((name) => ({ category: 'Headphones', brand: 'JBL', name })),
  ...SONY_HEADPHONES.map((name) => ({ category: 'Headphones', brand: 'Sony', name })),
  ...BEATS_HEADPHONES.map((name) => ({ category: 'Headphones', brand: 'Beats', name })),

  ...PS_MODELS.map((name) => ({ category: 'PlayStation', brand: 'Sony', name })),

  ...JBL_AUDIO.map((name) => ({ category: 'Audio & Music Equipment', brand: 'JBL', name })),
  ...SONY_AUDIO.map((name) => ({ category: 'Audio & Music Equipment', brand: 'Sony', name })),
  ...MARSHALL_AUDIO.map((name) => ({ category: 'Audio & Music Equipment', brand: 'Marshall', name })),

  ...APPLE_WATCH.map((name) => ({ category: 'iWatch', brand: 'Apple', name })),

  ...APPLE_ACCESSORIES.map((name) => ({ category: 'Accessories', brand: 'Apple', name })),
  ...SONY_ACCESSORIES.map((name) => ({ category: 'Accessories', brand: 'Sony', name })),
  ...GENERIC_ACCESSORIES.map((name) => ({ category: 'Accessories', brand: 'Generic', name })),
];

// Colors for every gadget we stock: all iPhone finishes (iPhone 11 to
// iPhone 18 Pro, Air, 17e), Samsung Galaxy S / Z / A series, Google Pixel,
// JBL speakers, plus everyday colors. Alphabetical so it's quick to find in
// the dropdown. Names match the maker's box label; hex values are approximate.
export const COLOR_PALETTE: { name: string; hex: string }[] = [
  { name: 'Aloe', hex: '#c5dfb8' }, // Pixel 8a
  { name: 'Alpine Green', hex: '#576856' }, // iPhone 13 Pro
  { name: 'Amber Yellow', hex: '#e9c46a' }, // Galaxy S24
  { name: 'Barely Blue', hex: '#c9dbe8' }, // Pixel 4a
  { name: 'Bay', hex: '#a7c4e0' }, // Pixel 8 Pro
  { name: 'Beige', hex: '#d8c8b0' },
  { name: 'Berry', hex: '#9c3d5a' }, // Pixel 10a
  { name: 'Black', hex: '#1c1c1e' },
  { name: 'Black Titanium', hex: '#3b3b3d' }, // iPhone 15 Pro / 16 Pro
  { name: 'Blue', hex: '#3b63f0' },
  { name: 'Blue Black', hex: '#1f2638' }, // Galaxy S25
  { name: 'Blue Shadow', hex: '#3c4a63' }, // Galaxy Z Fold7 / Flip7
  { name: 'Blue Titanium', hex: '#3f4a5c' }, // iPhone 15 Pro
  { name: 'Blush', hex: '#f0c4c0' }, // soft pink
  { name: 'Bronze', hex: '#a97142' },
  { name: 'Brown', hex: '#7a5236' },
  { name: 'Burgundy', hex: '#5e1f2b' }, // iPhone 18 Pro
  { name: 'Canyon', hex: '#e9a283' }, // Pixel 11 Pro
  { name: 'Chalk', hex: '#ece9e1' }, // Pixel 6a
  { name: 'Champagne', hex: '#e9dcc3' },
  { name: 'Charcoal', hex: '#36393f' }, // Pixel 6a / 7a
  { name: 'Clearly White', hex: '#f3f3f1' }, // Pixel 4
  { name: 'Cloud White', hex: '#f2f1ec' }, // iPhone Air
  { name: 'Cloudy White', hex: '#efeee8' }, // Pixel 6 Pro
  { name: 'Cobalt Violet', hex: '#5b4b8a' }, // Galaxy S24 / S26 Ultra
  { name: 'Copper', hex: '#b87333' },
  { name: 'Coral', hex: '#ff6e5a' }, // iPhone XR
  { name: 'Coral Red', hex: '#e5554b' }, // Galaxy Z Flip7 / S25
  { name: 'Cosmic Orange', hex: '#e8792b' }, // iPhone 17 Pro
  { name: 'Crafted Black', hex: '#1b1b1d' }, // Galaxy Z Fold6 / Flip6
  { name: 'Cream', hex: '#f1e9d6' }, // Galaxy S23
  { name: 'Dark Blue', hex: '#1f3a68' },
  { name: 'Dark Bronze', hex: '#5b4a3a' }, // Apple Watch Series 12
  { name: 'Dark Green', hex: '#24432f' },
  { name: 'Deep Blue', hex: '#2c3a55' }, // iPhone 17 Pro
  { name: 'Deep Purple', hex: '#594f63' }, // iPhone 14 Pro
  { name: 'Desert Titanium', hex: '#b3987a' }, // iPhone 16 Pro
  { name: 'Fog', hex: '#c9ccd0' }, // Pixel 10a / 11 Pro
  { name: 'Frost', hex: '#d8e2ea' }, // Pixel 10 / 11
  { name: 'Glacier', hex: '#d9e4ea' }, // iPhone 18 Pro
  { name: 'Gold', hex: '#e8d2a6' },
  { name: 'Graphite', hex: '#4a4a4c' }, // iPhone 12 Pro / 13 Pro, Galaxy A56
  { name: 'Gray', hex: '#8e8e93' },
  { name: 'Green', hex: '#3f6b4f' },
  { name: 'Hazel', hex: '#8f9584' }, // Pixel 8 / 9 Pro
  { name: 'Hibiscus', hex: '#e0457b' }, // Pixel 11
  { name: 'Icy Blue', hex: '#bcd5ea' }, // Galaxy S25
  { name: 'Indigo', hex: '#3e4a8c' }, // Pixel 10
  { name: 'Iris', hex: '#8b86c9' }, // Pixel 9a
  { name: 'Jade', hex: '#9cc5a8' }, // Pixel 10 Pro
  { name: 'Jet Black', hex: '#0b0b0c' }, // iPhone 7, Galaxy Z Fold7 / Flip7
  { name: 'Just Black', hex: '#1e1e20' }, // Pixel 4 / 5
  { name: 'Kinda Coral', hex: '#f2a48b' }, // Pixel 6
  { name: 'Lavender', hex: '#c9b8e0' }, // iPhone 17, Galaxy A36, Pixel 10a
  { name: 'Lemon', hex: '#f3e48a' }, // Galaxy A55
  { name: 'Lemongrass', hex: '#d4d98a' }, // Pixel 10
  { name: 'Light Blue', hex: '#a9cbea' },
  { name: 'Light Gold', hex: '#e9dcc0' }, // iPhone Air
  { name: 'Light Gray', hex: '#c7c9cc' }, // Galaxy A56
  { name: 'Light Green', hex: '#b5d6a7' }, // Galaxy A16
  { name: 'Lilac', hex: '#c8a2c8' }, // Galaxy A55
  { name: 'Lime', hex: '#c6e377' }, // Galaxy A36
  { name: 'Marble Gray', hex: '#b9b9b6' }, // Galaxy S24
  { name: 'Maroon', hex: '#6d1f2b' },
  { name: 'Midnight', hex: '#2b2d33' }, // iPhone 13 / 14
  { name: 'Midnight Green', hex: '#4e5851' }, // iPhone 11 Pro
  { name: 'Mint', hex: '#bfe3d0' }, // Galaxy S25 / Z Fold7 / Flip7
  { name: 'Mist Blue', hex: '#a9bfd6' }, // iPhone 17
  { name: 'Moonstone', hex: '#8a93a0' }, // Pixel 10 Pro
  { name: 'Mostly Black', hex: '#232326' }, // Pixel 5a
  { name: 'Multicolor', hex: '#999999' },
  { name: 'Natural Titanium', hex: '#9b958c' }, // iPhone 15 Pro / 16 Pro
  { name: 'Navy', hex: '#1f2a4d' }, // Galaxy S25 / Fold6
  { name: 'Night Blue', hex: '#26304a' }, // Apple Watch Series 12 Ceramic
  { name: 'Not Pink', hex: '#f0c9c4' }, // Pixel 4
  { name: 'Obsidian', hex: '#202124' }, // Google Pixel
  { name: 'Oh So Orange', hex: '#f28a3c' }, // Pixel 4
  { name: 'Olive', hex: '#6b6b3a' }, // Galaxy A56, Pixel 11 Pro / Pro Fold
  { name: 'Onyx Black', hex: '#1d1d1f' }, // Galaxy S24
  { name: 'Orange', hex: '#f08a24' },
  { name: 'Pacific Blue', hex: '#2f4f66' }, // iPhone 12 Pro
  { name: 'Peach', hex: '#f4c2a8' }, // Galaxy Z Flip6 / A26
  { name: 'Pearl White', hex: '#f1efea' }, // Apple Watch Series 12 Ceramic
  { name: 'Peony', hex: '#f2b8c6' }, // Pixel 9 / 9a
  { name: 'Phantom Black', hex: '#1a1a1c' }, // Galaxy S23 and older
  { name: 'Pink', hex: '#e8b4c0' },
  { name: 'Pink Gold', hex: '#e9c7bd' }, // Galaxy S25 / S26 Ultra
  { name: 'Pistachio', hex: '#c3d6a0' }, // Pixel 11
  { name: 'Porcelain', hex: '#ece7df' }, // Google Pixel
  { name: 'Purple', hex: '#8a7ec8' },
  { name: 'Radiant Gold', hex: '#d9b779' }, // Apple Watch Series 12 Titanium
  { name: 'Red', hex: '#c7342e' }, // (PRODUCT)RED, JBL
  { name: 'Rose', hex: '#e7b5b2' }, // Pixel 8
  { name: 'Rose Gold', hex: '#eecfc6' },
  { name: 'Rose Quartz', hex: '#f1cfcc' }, // Pixel 9 Pro
  { name: 'Sage', hex: '#aebba2' }, // iPhone 17, Pixel 6a
  { name: 'Sea', hex: '#a8d3d6' }, // Pixel 7a
  { name: 'Sierra Blue', hex: '#9bb5ce' }, // iPhone 13 Pro
  { name: 'Silver', hex: '#d6d8db' },
  { name: 'Silver Shadow', hex: '#b8bbbf' }, // Galaxy S25 / S26 Ultra / Fold7
  { name: 'Sky Blue', hex: '#bcd3e8' }, // iPhone Air, Galaxy S26 Ultra
  { name: 'Snow', hex: '#f4f4f2' }, // Pixel 7 / 7a
  { name: 'Soft Pink', hex: '#f1d4d6' }, // iPhone 17e
  { name: 'Sorta Sage', hex: '#b9c9b0' }, // Pixel 5
  { name: 'Sorta Seafoam', hex: '#bfe0cf' }, // Pixel 6
  { name: 'Sorta Sunny', hex: '#f3e3a1' }, // Pixel 6 Pro
  { name: 'Space Black', hex: '#2e2c2e' }, // iPhone 14 Pro / Air
  { name: 'Space Gray', hex: '#4b4c50' },
  { name: 'Squad (Camo)', hex: '#5b6247' }, // JBL
  { name: 'Starlight', hex: '#ece6dd' }, // iPhone 13 / 14
  { name: 'Stormy Black', hex: '#2b2d31' }, // Pixel 6 / 6 Pro
  { name: 'Teal', hex: '#5fb3b0' }, // iPhone 16, JBL
  { name: 'Titanium Black', hex: '#2f2f31' }, // Galaxy S24 / S25 Ultra
  { name: 'Titanium Gray', hex: '#7d7f82' }, // Galaxy S24 / S25 Ultra
  { name: 'Titanium Icy Blue', hex: '#b7cfe2' }, // Galaxy S25 Edge
  { name: 'Titanium Jade Green', hex: '#6f8f7d' }, // Galaxy S25 Ultra
  { name: 'Titanium Jet Black', hex: '#141416' }, // Galaxy S25 Ultra / Edge
  { name: 'Titanium Pink Gold', hex: '#e3c3b6' }, // Galaxy S25 Ultra
  { name: 'Titanium Silver', hex: '#c9cbcd' }, // Galaxy S25 Edge
  { name: 'Titanium Silverblue', hex: '#8fa3b8' }, // Galaxy S25 Ultra
  { name: 'Titanium Violet', hex: '#6c5a86' }, // Galaxy S24 Ultra
  { name: 'Titanium Whitesilver', hex: '#e2e2e0' }, // Galaxy S25 Ultra
  { name: 'Titanium Yellow', hex: '#e3cf88' }, // Galaxy S24 Ultra
  { name: 'Transparent', hex: '#e5e7eb' },
  { name: 'Turquoise', hex: '#40c4c0' },
  { name: 'Ultramarine', hex: '#5865d9' }, // iPhone 16
  { name: 'Violet', hex: '#7a52b3' },
  { name: 'White', hex: '#f5f5f7' },
  { name: 'White Titanium', hex: '#e3e0da' }, // iPhone 15 Pro / 16 Pro
  { name: 'Wintergreen', hex: '#a5c9a8' }, // Pixel 9
  { name: 'Yellow', hex: '#f5d75e' },
];

export function categoryToSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
