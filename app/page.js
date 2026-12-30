'use client'
import {useEffect,useRef,useState} from 'react'
export default function Portal(){
 const host=useRef(null)
 const [error,setError]=useState('')
 const [offline,setOffline]=useState(false)
 const [loading,setLoading]=useState(true)
 useEffect(()=>{
  let cancelled=false
  const restore=event=>{if(event.persisted)location.reload()}
  window.addEventListener('pageshow',restore)
  let timeout
  async function start(){
   const res=await fetch('/api/portal',{cache:'no-store'})
   if(cancelled)return
   if(res.status===401){setLoading(false);return}
   if(!res.ok)throw Error()
   const data=await res.json()
   const {mount}=await import(/* webpackIgnore: true */ '/register.mjs')
   if(!cancelled){mount(host.current,data);timeout=setTimeout(()=>location.reload(),30*60*1000)}
  }
  start().catch(()=>{setLoading(false);setOffline(true)})
  return ()=>{cancelled=true;clearTimeout(timeout);window.removeEventListener('pageshow',restore)}
 },[])
 async function login(e){
  e.preventDefault()
  const body=new URLSearchParams(new FormData(e.currentTarget))
  setLoading(true)
  try{
   const res=await fetch('/api/portal',{method:'POST',body})
   if(res.ok&&(await res.json()).ok){location.reload();return}
   setError(res.status===401?'Check your administrator login.':'Service unavailable. Please retry.')
  }catch{setError('Connection interrupted.')}
  setLoading(false)
 }
 if(offline)return <section className="signin"><strong>ARYA MANGAL NIDHI LIMITED</strong><h1>Service unavailable</h1><p>The secure register is offline. No transaction has been submitted.</p><button onClick={()=>location.reload()}>Retry connection</button></section>
 return <><div ref={host} style={{display:'contents'}}/>{!loading&&<form className="signin" onSubmit={login}><strong>ARYA MANGAL NIDHI LIMITED</strong><h1>Sign in</h1><p>Administrator access</p><label>Username<input required name="user" autoComplete="username"/></label><label>Password<input type="password" name="pw" autoComplete="current-password" required/></label><button>Sign me in</button><p role="alert">{error}</p></form>}</>
}
