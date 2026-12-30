// Turns an account into an admin:   npm run make-admin -- you@email.com
// On your own PC, stop "npm run dev" first: the local database can only be open once.
const email = process.argv[2]?.trim().toLowerCase();
if (!email) { console.log("Write the email too:  npm run make-admin -- you@email.com"); process.exit(1); }
const sql = "update users set role = 'admin' where email = $1 returning name";
let rows;
if (process.env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect(); rows = (await c.query(sql, [email])).rows; await c.end();
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = await PGlite.create(".data/db"); rows = (await db.query(sql, [email])).rows; await db.close();
}
console.log(rows.length ? `${rows[0].name} is now an admin.` : `No account uses ${email}. Create it on the website first.`);
