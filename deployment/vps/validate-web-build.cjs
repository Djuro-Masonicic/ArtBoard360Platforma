'use strict';
for (const name of ['NEXT_PUBLIC_API_BASE_URL', 'SITE_BASE_URL']) {
  const url = new URL(process.env[name] || '');
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw Error(name + ' must be a public HTTPS origin, without credentials or path');
}
for (const name of ['DATABASE_URL','DIRECT_URL','R2_SECRET_ACCESS_KEY','RESEND_API_KEY','ALLSECURE_API_PASSWORD','ALLSECURE_SHARED_SECRET'])
  if (process.env[name]) throw Error('Private service credentials must not be passed to the Web build');
