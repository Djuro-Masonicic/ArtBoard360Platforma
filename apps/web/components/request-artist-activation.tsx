'use client';
import { useState } from 'react';
import { authStyles as styles } from './auth-page-shell';
export function RequestArtistActivation(){
 const[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 return <form className={styles.form} onSubmit={async e=>{e.preventDefault();if(busy)return;const form=new FormData(e.currentTarget);setBusy(true);try{const r=await fetch('/api/auth/artist/resend-activation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:form.get('email')})});setMessage(r.ok?'Ako je aktivacija dostupna, poslali smo novi link.':'Zahtjev trenutno nije dostupan. Pokušaj kasnije.')}catch{setMessage('Zahtjev trenutno nije dostupan. Pokušaj kasnije.')}finally{setBusy(false)}}}>
 <label className={styles.field}>E-mail<input className={styles.input} name="email" type="email" maxLength={254} required autoComplete="email"/></label>
 <button className={styles.primaryButton} disabled={busy} type="submit">Pošalji novi link</button><p role="status">{message}</p></form>;
}
