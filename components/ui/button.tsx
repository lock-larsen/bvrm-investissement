import React from 'react';

export const buttonClass = 'inline-flex cursor-pointer items-center justify-center gap-5 rounded-md bg-[#c9a227] px-[23px] py-[15px] text-xs font-[750] leading-[1.4] text-[#102f52] transition-[background-color,translate] duration-200 hover:-translate-y-0.5 hover:bg-[#dbb942] focus-ring disabled:cursor-not-allowed disabled:opacity-40 print:hidden [&>svg]:shrink-0 [&>svg]:transition-transform [&>svg]:duration-200 hover:[&>svg]:translate-x-[3px] hover:[&>svg]:-translate-y-[2px]';

export function Button({className='',...props}:React.ButtonHTMLAttributes<HTMLButtonElement>){return <button className={className?`${buttonClass} ${className}`:buttonClass} {...props}/>}
