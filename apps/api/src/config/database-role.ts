import { Prisma } from '@prisma/client';
/** No ENV-selectable role bypass. Owner/member checks include SET ROLE powers. */
export async function verifyRuntimeDatabaseRole(tx:Pick<Prisma.TransactionClient,'$queryRaw'>) {
 const rows=await tx.$queryRaw<Array<{safe:boolean}>>`SELECT
 current_user='artboard_app' AND NOT r.rolsuper AND NOT r.rolcreatedb AND NOT r.rolcreaterole AND NOT r.rolreplication AND NOT r.rolbypassrls
 AND NOT pg_has_role(current_user,d.datdba,'MEMBER')
 AND NOT has_schema_privilege(current_user,'public','CREATE')
 AND NOT has_database_privilege(current_user,current_database(),'CREATE,TEMPORARY')
 AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','S','v','m','f') AND pg_has_role(current_user,c.relowner,'MEMBER'))
 AND NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND pg_has_role(current_user,p.proowner,'MEMBER'))
 AND NOT EXISTS(SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typtype IN ('e','d') AND pg_has_role(current_user,t.typowner,'MEMBER'))
 AND NOT EXISTS(SELECT 1 FROM pg_roles owner WHERE owner.rolname IN ('artboard_owner','artboard_migrator','artboard_bootstrap') AND pg_has_role(current_user,owner.oid,'MEMBER'))
 AS safe FROM pg_roles r JOIN pg_database d ON d.datname=current_database() WHERE r.rolname=current_user`;
 if(rows.length!==1||rows[0]?.safe!==true)throw Error('Restricted non-owner runtime database role required');
}
