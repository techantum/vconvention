INSERT INTO "permissions" ("key", "resource", "action", "description")
SELECT
  'dropdown_settings.' || actions.action,
  'dropdown_settings',
  actions.action::"permission_action",
  actions.action || ' dropdown settings'
FROM (VALUES
  ('view'),
  ('create'),
  ('update'),
  ('delete')
) AS actions(action)
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT roles.id, permissions.id
FROM "roles"
INNER JOIN "permissions" ON permissions.resource = 'dropdown_settings'
WHERE roles.key = 'super_admin'
ON CONFLICT DO NOTHING;
