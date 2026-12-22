import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { migrationDatabaseConfig } from '../src/config/database-connection';
import { readDeploymentProfile } from '../src/config/deployment-profile';
import { randomUUID } from 'node:crypto';
type Role='ADMIN'|'SUPER_ADMIN';
export async function assignAdminRole(db: PrismaClient, input:{id:string;expected:Role;role:Role}) {
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(input.id)||!['ADMIN','SUPER_ADMIN'].includes(input.expected)||!['ADMIN','SUPER_ADMIN'].includes(input.role)||input.expected===input.role)throw Error('Invalid role change');
  await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "AdminUser" WHERE "id"=${input.id}::uuid FOR UPDATE`;
    const actor=await tx.adminUser.findUnique({where:{id:input.id},select:{role:true}});
    if(!actor||actor.role!==input.expected)throw Error('Administrator or expected role does not match');
    await tx.adminUser.update({where:{id:input.id},data:{role:input.role}});
    await tx.$executeRaw`INSERT INTO "AuditLog" ("actorId","action","entityId","requestId","release","beforeSummary","afterSummary")
      VALUES (${input.id}::uuid,'admin.role',${input.id}::uuid,${randomUUID()}::uuid,'role-procedure',
      ${JSON.stringify({status:input.expected})}::jsonb,${JSON.stringify({status:input.role})}::jsonb)`;
  });
}
async function main(){
  if(readDeploymentProfile()!=='vps'||process.env.NODE_ENV!=='production'||process.env.APP_ENV!=='production'||process.env.VPS_RESOURCE_ACKNOWLEDGEMENT!=='dedicated-production-resources')throw Error('Explicit VPS administration context required');
  const args=process.argv.slice(2);
  if(args.length!==7||args[0]!=='--id'||args[2]!=='--expect'||args[4]!=='--role'||args[6]!=='--confirm')throw Error('Expected --id UUID --expect ROLE --role ROLE --confirm');
  // Deliberately use the one-shot migrator identity. The runtime and bootstrap
  // roles gain no new database grants. This operator procedure uses DIRECT_URL,
  // exactly as the existing one-shot migration tooling does.
  const db=new PrismaClient({adapter:new PrismaPg(migrationDatabaseConfig(process.env.DIRECT_URL??'')),log:[]});
  try{await assignAdminRole(db,{id:args[1]!,expected:args[3] as Role,role:args[5] as Role});console.info('Administrator role updated and audited.');}
  finally{await db.$disconnect();}
}
if(require.main===module)void main().catch(()=>{console.error('Role change failed; verify administrator, expected role, authorization and database TLS.');process.exitCode=1;});
