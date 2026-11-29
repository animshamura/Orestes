-- Accounts
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';

-- Catalog
CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    price_cents INT NOT NULL CHECK (price_cents >= 0),
    hue INT NOT NULL DEFAULT 220,
    blurb TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Orders
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_cents INT NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_cents INT NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code TEXT;
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);

CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES products(id),
    name VARCHAR(255) NOT NULL,          -- name and price are copied so history survives catalog edits
    qty INT NOT NULL CHECK (qty > 0),
    price_cents INT NOT NULL CHECK (price_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

-- Seed catalog (only when empty)
INSERT INTO products (name, category, price_cents, hue, blurb)
SELECT * FROM (VALUES
  ('35mm f/1.4 Prime',        'Lenses',  89900, 265, 'Fast, sharp wide-normal for low light and street work.'),
  ('85mm f/1.8 Portrait',     'Lenses',  74900, 330, 'Soft background falloff with crisp eyes.'),
  ('24–70mm f/2.8 Zoom',      'Lenses', 179900, 200, 'The one-lens kit for events and travel.'),
  ('100mm f/2.8 Macro',       'Lenses',  64900, 150, '1:1 magnification with a smooth focus ring.'),
  ('Mirrorless Body, 33MP',   'Bodies', 219900, 220, 'Stabilised sensor, dual card slots, 4K60 video.'),
  ('Circular Polariser 67mm', 'Filters',  6900, 180, 'Cuts glare and deepens skies. Slim frame.'),
  ('ND1000 Filter 67mm',      'Filters',  8900,  30, 'Ten stops for silky water and long exposures.'),
  ('Carbon Travel Tripod',    'Support', 27900,  95, '1.2 kg, folds to 40 cm, holds 10 kg.')
) AS v(name, category, price_cents, hue, blurb)
WHERE NOT EXISTS (SELECT 1 FROM products);
