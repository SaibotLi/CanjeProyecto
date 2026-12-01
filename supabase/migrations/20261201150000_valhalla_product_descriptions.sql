begin;

-- Agrega descripciones simples a los productos existentes de Valhalla Space
-- solo cuando aún no tienen descripción cargada.
update public.menu_items m
set description = v.description
from public.businesses b,
(
  values
    ('Agua mineral', 'Agua mineral sin gas bien fría, botella individual de 500 ml.'),
    ('Aperitivo', 'Trago aperitivo clásico servido con hielo y rodaja cítrica.'),
    ('Brahma en botella', 'Cerveza rubia suave y refrescante, botella de 1 litro bien helada.'),
    ('Brahma en lata', 'Cerveza rubia ligera en lata de 473 ml, lista para disfrutar bien fría.'),
    ('Cerveza tirada', 'Pinta de cerveza artesanal tirada directamente de barril, bien fría.'),
    ('Fernet Branca', 'Fernet Branca con gaseosa cola, hielo y la medida justa.'),
    ('Gaseosa cola', 'Gaseosa cola clásica bien fría con hielo.'),
    ('Gaseosa lima limón', 'Gaseosa lima limón refrescante servida bien fría.'),
    ('Gin tonic', 'Gin combinado con agua tónica, mucho hielo y toque cítrico.'),
    ('Jugo de naranja', 'Jugo de naranja fresco y natural servido bien frío.'),
    ('Limonada', 'Limonada casera fresca con limón exprimido y menta.'),
    ('Soda', 'Sifón o botella de soda burbujeante bien fría.'),
    ('Vino blanco', 'Copa de vino blanco fresco y frutado, servido a temperatura ideal.'),
    ('Vino tinto', 'Copa de vino tinto suave y equilibrado, ideal para acompañar la noche.')
) as v(name, description)
where m.business_id = b.id
  and b.slug = 'valhalla-space'
  and m.name = v.name
  and (m.description is null or btrim(m.description) = '');

commit;
