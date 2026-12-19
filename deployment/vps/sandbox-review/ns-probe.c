/* Review-only offline diagnostics. No shell, external services or shared state.
 * Linux x86_64 only; each invocation belongs in its own disposable container.
 * No seccomp/AppArmor policy is installed by this executable. */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <sched.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <unistd.h>
#if !defined(__linux__) || !defined(__x86_64__)
#error Linux x86_64 required
#endif
static int write_map(const char *name, unsigned long id) {
  char line[80]; int n=snprintf(line,sizeof(line),"%lu %lu 1\n",id,id);
  int fd=open(name,O_WRONLY); if(fd<0)return -1;
  ssize_t done=write(fd,line,(size_t)n); int saved=errno;close(fd);errno=saved;
  return done==n?0:-1;
}
static long raw_clone(unsigned long flags) {
  long pid=syscall(SYS_clone,flags,NULL,NULL,NULL,0UL);
  if(pid==0)_exit(0);
  if(pid>0){int status;if(waitpid((pid_t)pid,&status,0)<0)return -1;if(!WIFEXITED(status)||WEXITSTATUS(status)!=0){errno=ECHILD;return -1;}}
  return pid;
}
int main(int argc,char **argv) {
  if(argc!=3 || getuid()!=999 || getgid()!=987){fputs("Usage: ns-probe MODE allowed|eperm|enosys (UID999/GID987)\n",stderr);return 2;}
  char security[8192];int fd=open("/proc/self/status",O_RDONLY);if(fd<0)return 2;
  ssize_t n=read(fd,security,sizeof(security)-1);close(fd);if(n<0)return 2;security[n]=0;
  if(!strstr(security,"NoNewPrivs:\t1\n")||!strstr(security,"Seccomp:\t2\n")||!strstr(security,"CapEff:\t0000000000000000\n")||!strstr(security,"CapBnd:\t0000000000000000\n")){fputs("Security prerequisites missing\n",stderr);return 2;}
  const char *mode=argv[1],*expected=argv[2];long rc;errno=0;
  if(!strcmp(mode,"unshare-user"))rc=syscall(SYS_unshare,CLONE_NEWUSER);
  else if(!strcmp(mode,"unshare-user-pid"))rc=syscall(SYS_unshare,CLONE_NEWUSER|CLONE_NEWPID);
  else if(!strcmp(mode,"unshare-user-net"))rc=syscall(SYS_unshare,CLONE_NEWUSER|CLONE_NEWNET);
  else if(!strcmp(mode,"unshare-mount"))rc=syscall(SYS_unshare,CLONE_NEWNS);
  else if(!strcmp(mode,"unshare-user-mount"))rc=syscall(SYS_unshare,CLONE_NEWUSER|CLONE_NEWNS);
  else if(!strcmp(mode,"clone-user"))rc=raw_clone(CLONE_NEWUSER|SIGCHLD);
  else if(!strcmp(mode,"clone-user-pid-net"))rc=raw_clone(CLONE_NEWUSER|CLONE_NEWPID|CLONE_NEWNET|SIGCHLD);
  else if(!strcmp(mode,"clone-user-mount"))rc=raw_clone(CLONE_NEWUSER|CLONE_NEWNS|SIGCHLD);
  else if(!strcmp(mode,"clone-user-uts"))rc=raw_clone(CLONE_NEWUSER|CLONE_NEWUTS|SIGCHLD);
  else if(!strcmp(mode,"clone-user-ipc"))rc=raw_clone(CLONE_NEWUSER|CLONE_NEWIPC|SIGCHLD);
  else if(!strcmp(mode,"nested-pid")){
    uid_t uid=getuid();gid_t gid=getgid();rc=syscall(SYS_unshare,CLONE_NEWUSER);
    if(rc==0){fd=open("/proc/self/setgroups",O_WRONLY);if(fd>=0){if(write(fd,"deny",4)!=4){close(fd);return 2;}close(fd);}
      if(write_map("/proc/self/uid_map",uid)||write_map("/proc/self/gid_map",gid))return 2;
      rc=raw_clone(CLONE_NEWPID|SIGCHLD);}
  }
  else if(!strcmp(mode,"clone3"))rc=syscall(SYS_clone3,NULL,0);
  else if(!strcmp(mode,"setns-net"))rc=syscall(SYS_setns,-1,CLONE_NEWNET);
  else if(!strcmp(mode,"setns-any"))rc=syscall(SYS_setns,-1,0);
  else if(!strcmp(mode,"mount"))rc=syscall(SYS_mount,NULL,NULL,NULL,0UL,NULL);
  else if(!strcmp(mode,"chroot"))rc=syscall(SYS_chroot,"/");
  else if(!strcmp(mode,"bpf"))rc=syscall(SYS_bpf,0,NULL,0);
  else {fputs("Unknown probe mode\n",stderr);return 2;}
  int error=rc<0?errno:0;
  int ok=(!strcmp(expected,"allowed")&&rc>=0)||(!strcmp(expected,"eperm")&&rc<0&&error==EPERM)||(!strcmp(expected,"enosys")&&rc<0&&error==ENOSYS);
  printf("{\"probe\":\"%s\",\"expected\":\"%s\",\"return\":%ld,\"errno\":%d,\"pass\":%s}\n",mode,expected,rc,error,ok?"true":"false");
  return ok?0:1;
}
