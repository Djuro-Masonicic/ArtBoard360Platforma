'use client';
import { useEffect,useRef,useState } from 'react';
import { ArtistSetupPasswordForm } from './artist-setup-password-form';
import Link from 'next/link';
export function ArtistActivation(){
 const[token,setToken]=useState<string|null>(null);
 const initialized=useRef(false);
 useEffect(()=>{if(initialized.current)return;initialized.current=true;const value=new URLSearchParams(location.hash.slice(1)).get('token')??'';history.replaceState(null,'',location.pathname);setToken(/^[a-f0-9]{64}$/.test(value)?value:'')},[]);
 if(token===null)return <p role="status">Pripremamo aktivaciju…</p>;
 return <>{token?<ArtistSetupPasswordForm token={token}/>:<p role="alert">Aktivacioni link nije ispravan.</p>}<p><Link href="/artist/request-activation">Zatraži novi aktivacioni link</Link></p></>;
}
