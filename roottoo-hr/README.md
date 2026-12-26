# Roottoo HR

## Setup
1. Supabase: create a project. In SQL Editor, paste all of `schema.sql` and run it once.
2. Authentication settings: turn off "Confirm email" (or set up your own SMTP). HR activation still blocks strangers.
3. Put your project URL and anon/publishable key in `public/config.js`.
4. GitHub: create a repository and upload these files, keeping the folders.
5. Netlify: Add new project > Import from GitHub > choose the repository > Deploy.
6. Open the site, create your own account, then run in Supabase SQL Editor:
   `update public.profiles set role='admin', active=true where email='you@example.com';`
7. Sign in. Staff create accounts; check it is really them, then activate in People.

## On phones
Open the site in Chrome (Android) or Safari (iPhone) and choose "Add to Home screen".

## Before real use
- Test with dummy data using one admin and one employee account.
- Check the current Supabase and Netlify free-plan limits. Free Supabase projects can pause when idle.
- Export your data regularly.
