-- Zamjene za PostGIS: koriste se SAMO kad PostGIS nije instaliran na računaru (tada se zone na karti ne testiraju).
-- PostGIS nije potreban za testove prava i novca; tipovi i funkcije su zamjene (zone na karti se NE testiraju ovdje)
create domain geometry as text; create domain geography as text;
create function st_multi(text) returns text language sql as $$ select $1 $$;
create function st_geomfromtext(text,int) returns text language sql as $$ select $1 $$;
create function st_asgeojson(text) returns text language sql as $$ select '{"type":"MultiPolygon","coordinates":[]}' $$;
create function st_centroid(text) returns text language sql as $$ select $1 $$;
create function st_y(text) returns double precision language sql as $$ select 44.5380::double precision $$;
create function st_x(text) returns double precision language sql as $$ select 18.6730::double precision $$;
create function st_setsrid(text,int) returns text language sql as $$ select $1 $$;
create function st_makepoint(double precision,double precision) returns text language sql as $$ select 'pt' $$;
create function st_dwithin(text,text,int) returns boolean language sql as $$ select true $$;
create function st_distance(text,text) returns double precision language sql as $$ select 0::double precision $$;
