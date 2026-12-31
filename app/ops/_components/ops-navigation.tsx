"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useState} from "react";
import {LayoutDashboard, Images, CalendarDays, ChartSpline, FileText, FolderKanban, Library, Users, FileInput, LogOut, PanelLeft, Menu, X, Moon, Sun} from "lucide-react";
import {MarketingBadge} from "./marketing-badge";

const groups = [
  ["Workspace", [
    ["/ops", "Overview", LayoutDashboard],
    ["/ops/studio", "Marketing Studio", Images],
    ["/ops/content", "Content library", Library],
    ["/ops/content/calendar", "Calendar", CalendarDays],
  ]],
  ["Performance", [
    ["/ops/metrics", "Analytics", ChartSpline],
    ["/ops/reports", "Reports", FileText],
  ]],
  ["Management", [
    ["/ops/projects", "Projects", FolderKanban],
    ["/ops/accounts", "Accounts", Users],
    ["/ops/import", "Import", FileInput],
  ]],
] as const;

export function OpsNavigation({hosted,studio,reviewer}:{hosted:boolean;studio:boolean;reviewer?:boolean}){
  const path=usePathname();
  const [open,setOpen]=useState(false);
  const [compact,setCompact]=useState(false);
  const [dark,setDark]=useState(false);
  return <header className="opsRail" data-compact={compact} data-dark={dark} onKeyDown={e=>{if(e.key==="Escape")setOpen(false)}}>
    <div className="opsBrand"><span aria-hidden/> <b>BringhurstDO<small>Operations</small></b>
      <button className="opsMobile" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
      <button className="opsDesktop" title={compact?"Expand sidebar":"Collapse sidebar"} aria-expanded={!compact} onClick={()=>setCompact(!compact)}><PanelLeft/></button>
    </div>
    <nav aria-label="Ops navigation" data-open={open}>
      {groups.map(([title,links])=><div key={title}>
        <small>{title}</small>
        {links.map(([href,label,Icon])=>{
          if(reviewer&&href!=="/ops/accounts")return null;
          if(href==="/ops/studio"&&!studio)return null;
          const current=path===href||(href==="/ops/content"&&["/ops/content/new","/ops/content/series"].includes(path));
          return <Link key={href} prefetch={false} href={href} title={label} aria-label={label} aria-current={current?"page":undefined} onClick={()=>setOpen(false)}>
            <Icon/><span>{label}</span>{hosted&&href==="/ops/studio"&&<MarketingBadge/>}
          </Link>;
        })}
      </div>)}
      <div className="opsBottom">
        <button title="Dark mode" aria-pressed={dark} onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}<span>{dark?"Light":"Dark"} mode</span></button>
        <a href="/ops/logout" title="Log out"><LogOut/><span>Log out</span></a>
      </div>
    </nav>
  </header>
}
