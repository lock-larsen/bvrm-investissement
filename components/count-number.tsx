'use client';
import {useEffect,useRef} from 'react';
import {animate,motion,useInView,useMotionValue,useReducedMotion,useTransform} from 'framer-motion';

/** Preserve the exact final text while animating only its numeric portion. */
export function CountNumber({text}:{text:string}){
const ref=useRef<HTMLSpanElement>(null);
const visible=useInView(ref,{amount:0.2,margin:'0px 0px -24px 0px'});
const reduced=useReducedMotion();
const match=text.match(/^([^\d\u2212-]*)([\u2212-]?\d(?:[\d\s\u00a0\u202f]*\d)?(?:[.,]\d+)?)(.*)$/);
const raw=match?.[2]||'0';
const target=Number(raw.replace(/[\s\u00a0\u202f]/g,'').replace(',','.').replace('\u2212','-'));
const decimals=raw.match(/[.,](\d+)/)?.[1].length||0;
const number=useMotionValue(target);
const display=useTransform(number,value=>value===target?text:`${match?.[1]||''}${new Intl.NumberFormat('fr-FR',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(value)}${match?.[3]||''}`);
useEffect(()=>{
if(reduced){number.set(target);return;}
if(!visible){number.set(0);return;}
const animation=animate(number,target,{duration:1.25,ease:[0.16,1,0.3,1]});
return()=>animation.stop();
},[visible,reduced,target,text,number]);
return <span ref={ref} className="inline-grid whitespace-nowrap align-baseline [font-variant-numeric:tabular-nums]" aria-label={text}><span className="pointer-events-none invisible col-start-1 row-start-1 font-[inherit] text-[inherit] tracking-[inherit] print:visible" aria-hidden="true">{text}</span><motion.span className="col-start-1 row-start-1 font-[inherit] text-[inherit] tracking-[inherit] print:invisible" aria-hidden="true">{display}</motion.span></span>;
}
