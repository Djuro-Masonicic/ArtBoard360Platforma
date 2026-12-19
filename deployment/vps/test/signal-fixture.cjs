const {ManagedWorker,stopBackgroundWorkers}=require('../../../apps/api/dist/src/common/managed-worker');
const worker=new ManagedWorker('signal-fixture',true,2000);
void worker.run(async()=>{console.log('ACTIVE');await new Promise(r=>setTimeout(r,100));console.log('FINISHED')});
process.on('SIGTERM',()=>{void stopBackgroundWorkers().then(()=>{console.log('DB_DISCONNECTED');process.exit(0)},()=>process.exit(1))});
setTimeout(()=>process.exit(2),5000);
