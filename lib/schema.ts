// The shape of the database. Each entry runs once, in order, and is remembered.
// To change the database later, ADD a new entry at the end. Never edit an old one.
export const migrations: string[] = [
  /* 1: first version */ `
  create table users (
    id uuid primary key default gen_random_uuid(),
    username text not null unique,
    email text unique,
    password_hash text,
    name text not null,
    role text not null default 'user' check (role in ('user','admin')),
    status text not null default 'active' check (status in ('active','suspended','deleted')),
    avatar uuid, cover uuid,
    headline text not null default '', bio text not null default '',
    city text not null default '', hometown text not null default '',
    school text not null default '', workplace text not null default '',
    prefs jsonb not null default '{}',
    verified_as text,
    created_at timestamptz not null default now()
  );
  create table sessions (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    device text not null default '',
    created_at timestamptz not null default now(),
    expires_at timestamptz not null
  );
  create index on sessions(user_id);

  create table places (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    kind text not null check (kind in ('home','school','work','other')),
    label text not null,
    lat float8 not null, lng float8 not null,
    created_at timestamptz not null default now()
  );
  create index on places(user_id);

  create table photos (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references users(id) on delete cascade,
    mime text not null, bytes bytea not null,
    created_at timestamptz not null default now()
  );
  create index on photos(user_id);

  create table listings (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid references users(id) on delete cascade,
    kind text not null check (kind in ('eat','stay','work')),
    title text not null, description text not null default '',
    area text not null default '', address text not null default '',
    lat float8 not null, lng float8 not null,
    -- what the public sees; differs from lat/lng when the owner hides the exact spot
    pub_lat float8 not null, pub_lng float8 not null,
    approx boolean not null default false,
    price_min int, price_max int,
    price_unit text not null check (price_unit in ('person','month','day','hour')),
    -- hourly and daily pay turned into a monthly figure so jobs can be compared
    price_sort int,
    attrs jsonb not null default '{}',
    photos uuid[] not null default '{}',
    status text not null default 'active' check (status in ('active','paused','closed','removed')),
    source text not null default 'community' check (source in ('community','sample','osm')),
    source_ref text unique,
    rating_avg float8, rating_count int not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  create index on listings(kind, status);
  create index on listings(pub_lat, pub_lng);
  create index on listings(owner_id);
  create index on listings(price_sort);

  create table saves (
    user_id uuid not null references users(id) on delete cascade,
    listing_id uuid not null references listings(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_id, listing_id)
  );

  -- A review is about a listing or about a person, never both.
  create table reviews (
    id uuid primary key default gen_random_uuid(),
    author_id uuid not null references users(id) on delete cascade,
    listing_id uuid references listings(id) on delete cascade,
    subject_id uuid references users(id) on delete cascade,
    rating int not null check (rating between 1 and 5),
    body text not null,
    created_at timestamptz not null default now(),
    check ((listing_id is null) <> (subject_id is null)),
    unique (author_id, listing_id),
    unique (author_id, subject_id)
  );
  create index on reviews(listing_id);
  create index on reviews(subject_id);

  create table conversations (
    id uuid primary key default gen_random_uuid(),
    listing_id uuid references listings(id) on delete set null,
    starter_id uuid not null references users(id) on delete cascade,
    other_id uuid not null references users(id) on delete cascade,
    starter_read_at timestamptz not null default now(),
    other_read_at timestamptz not null default 'epoch',
    last_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    check (starter_id <> other_id)
  );
  create index on conversations(starter_id);
  create index on conversations(other_id);
  create table messages (
    id bigint generated always as identity primary key,
    conversation_id uuid not null references conversations(id) on delete cascade,
    sender_id uuid not null references users(id) on delete cascade,
    body text not null,
    created_at timestamptz not null default now()
  );
  create index on messages(conversation_id, id);
  create table blocks (
    blocker_id uuid not null references users(id) on delete cascade,
    blocked_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (blocker_id, blocked_id)
  );

  create table reports (
    id uuid primary key default gen_random_uuid(),
    reporter_id uuid not null references users(id) on delete cascade,
    listing_id uuid references listings(id) on delete cascade,
    subject_id uuid references users(id) on delete cascade,
    reason text not null, details text not null default '',
    status text not null default 'open' check (status in ('open','upheld','dismissed')),
    created_at timestamptz not null default now(),
    resolved_at timestamptz, resolved_by uuid references users(id) on delete set null
  );
  create unique index one_open_report_listing on reports(reporter_id, listing_id) where status = 'open';
  create unique index one_open_report_user on reports(reporter_id, subject_id) where status = 'open' and listing_id is null;
  create index on reports(listing_id) where status = 'open';

  create table verifications (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    kind text not null, details text not null,
    status text not null default 'open' check (status in ('open','approved','declined')),
    created_at timestamptz not null default now(),
    resolved_at timestamptz, resolved_by uuid references users(id) on delete set null
  );
  create unique index one_open_verification on verifications(user_id) where status = 'open';

  -- The public account history shown on profiles.
  create table events (
    id bigint generated always as identity primary key,
    user_id uuid not null references users(id) on delete cascade,
    type text not null, detail text not null default '',
    created_at timestamptz not null default now()
  );
  create index on events(user_id, id);

  create table rate_hits (key text not null, at timestamptz not null default now());
  create index on rate_hits(key, at);
  create table geocache (q text primary key, result jsonb not null, at timestamptz not null default now());
  `,
  /* 2: planner extras, street notes, alerts, visits, emails */ `
  create table notes (
    id uuid primary key default gen_random_uuid(),
    author_id uuid not null references users(id) on delete cascade,
    kind text not null, body text not null default '',
    lat float8 not null, lng float8 not null,
    yes int not null default 0, no int not null default 0,
    status text not null default 'active' check (status in ('active','removed')),
    created_at timestamptz not null default now()
  );
  create index on notes(lat, lng);
  create table note_votes (
    note_id uuid not null references notes(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    still_true boolean not null,
    created_at timestamptz not null default now(),
    primary key (note_id, user_id)
  );
  alter table reports add column note_id uuid references notes(id) on delete cascade;
  drop index one_open_report_user;
  create unique index one_open_report_user on reports(reporter_id, subject_id) where status = 'open' and listing_id is null and note_id is null;
  create unique index one_open_report_note on reports(reporter_id, note_id) where status = 'open';

  create table alerts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    name text not null, params text not null,
    created_at timestamptz not null default now()
  );
  create index on alerts(user_id);
  create table notices (
    id bigint generated always as identity primary key,
    user_id uuid not null references users(id) on delete cascade,
    text text not null, href text not null,
    read_at timestamptz,
    created_at timestamptz not null default now()
  );
  create index on notices(user_id, id);

  create table visits (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references conversations(id) on delete cascade,
    asker_id uuid not null references users(id) on delete cascade,
    at timestamptz not null, place text not null default '',
    status text not null default 'asked' check (status in ('asked','accepted','declined','cancelled')),
    created_at timestamptz not null default now()
  );
  create index on visits(conversation_id);

  alter table users add column email_ok boolean not null default false;
  create table email_tokens (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    kind text not null check (kind in ('reset','confirm')),
    email text not null,
    expires_at timestamptz not null
  );
  `,
  /* 3: sentences the AI voice already said, so each one is paid for only once */ `
  create table voice_clips (
    id text primary key,
    mime text not null, bytes bytea not null,
    used_at timestamptz not null default now()
  );
  `,
  /* 4: any kind of listing, and what people are going to */ `
  alter table listings drop constraint if exists listings_kind_check;
  alter table listings drop constraint if exists listings_price_unit_check;
  alter table listings drop constraint if exists listings_source_check;
  -- Counts per place per day. No names: we only want to know what is popular, not who went where.
  create table pulse (
    listing_id uuid not null references listings(id) on delete cascade,
    day date not null default current_date,
    opens int not null default 0, trips int not null default 0,
    primary key (listing_id, day)
  );
  create index on pulse(day);
  `,
  /* 5: what people report on the road, and friends who meet in the middle */ `
  create table road_reports (
    id uuid primary key default gen_random_uuid(),
    kind text not null,
    lat float8 not null, lng float8 not null,
    yes int not null default 1, no int not null default 0,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null
  );
  create index on road_reports(expires_at);
  create table meets (
    code text primary key,
    title text not null default '',
    want text not null default 'food',
    hour real,
    created_at timestamptz not null default now()
  );
  create table meet_people (
    id uuid primary key default gen_random_uuid(),
    meet_code text not null references meets(code) on delete cascade,
    name text not null, place text not null,
    lat float8 not null, lng float8 not null,
    mode text not null default 'car',
    secret text not null,
    vote text,
    created_at timestamptz not null default now()
  );
  create index on meet_people(meet_code);
  `,
];
