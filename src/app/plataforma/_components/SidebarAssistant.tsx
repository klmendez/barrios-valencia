"use client";

import Image from "next/image";
import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import type { AssistantCaseTopic } from "@/lib/assistant-case-data";
import type { AssistantEntryKind } from "@/lib/assistant-entries";
import { displayPlatformPerson, juanOwner } from "@/lib/platform-assigned-tasks";
import type { CaseRecord } from "@/lib/platform-types";
import { cn } from "@/lib/utils";
import { casePrimaryButton, caseSecondaryButton } from "./CaseSection";

export type AssistantMessage = {
  role: "user" | "assistant";
  text: string;
  caseIds?: string[];
  action?: "deadlines" | "select-update";
  caseAction?: { kind: "answer"; topic: AssistantCaseTopic; question: string } | { kind: "entry"; draftId: string } | { kind: "documents" };
};

const avatars = new Map([
  [juanOwner, "/images/animado/juan%20animado.png"],
  ["Luis Hernando Barrios", "/images/animado/luis%20animado.png"],
]);

export function SessionAvatar({ user, className }: { user: string; className?: string }) {
  const avatar = avatars.get(user);
  const style = cn("h-9 w-9 shrink-0 rounded-full bg-[#eaf3fd]", className);
  if (avatar) return <Image src={avatar} alt="" width={48} height={48} className={cn(style, "object-cover object-top")} />;
  const initials = user.trim().split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toLocaleUpperCase("es-CO");
  return <span aria-hidden="true" className={cn(style, "grid place-items-center text-xs font-semibold text-[#174778]")}>{initials}</span>;
}

type Props = {
  user: string;
  query: string;
  messages: AssistantMessage[];
  cases: CaseRecord[];
  shortcuts: { label: string; onSelect: () => void }[];
  onQueryChange: (query: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCaseSelect: (item: CaseRecord, message: AssistantMessage) => void;
  onOpenAgenda: () => void;
  onBack: () => void;
  caseActions?: { name: string; onSelect: (kind: AssistantEntryKind) => void };
  onAttach?: () => void;
  children: ReactNode;
};

export function SidebarAssistant({ user, query, messages, cases, shortcuts, onQueryChange, onSubmit, onCaseSelect, onOpenAgenda, onBack, caseActions, onAttach, children }: Props) {
  const transcript = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const name = displayPlatformPerson(user);

  useEffect(() => {
    const target = window.matchMedia("(min-width: 1024px)").matches ? input.current : back.current;
    target?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages]);

  return <section id="bv-sidebar-assistant" aria-labelledby="bv-assistant-title" className="flex min-h-0 flex-1 flex-col" onKeyDown={(event) => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      onBack();
    }
  }}>
    <header className="shrink-0 border-b border-[#dbe6f1] bg-[#f6faff] px-3.5 pb-3.5 pt-2">
      <button ref={back} type="button" onClick={onBack} className="inline-flex min-h-9 items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-[#174778] hover:bg-[#eaf3fd] focus-visible:outline-2 focus-visible:outline-[#16467a]">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
        Volver al menú
      </button>
      <div className="mt-1 flex items-center gap-2.5">
        <SessionAvatar user={user} className="h-11 w-11 border border-[#d4e3f1]" />
        <div className="min-w-0">
          <h2 id="bv-assistant-title" className="text-[15px] font-semibold text-[#10263c]">Asistente</h2>
          <p className="mt-0.5 break-words text-xs text-slate-600">{name}</p>
        </div>
      </div>
    </header>

    <div ref={transcript} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3.5 py-4">
      <div role="log" aria-label="Conversación con el asistente" className="space-y-3">
        <p className="mr-4 rounded-xl rounded-tl-sm bg-[#edf4fb] px-3 py-2.5 text-[13px] leading-5 text-[#10263c]">Hola, {name.split(/\s+/, 1)[0]}. ¿Qué necesitas hacer hoy?</p>
        {messages.map((message, index) => <div key={index} className={cn("flex", message.role === "user" && "justify-end")}>
          <div className={cn("min-w-0 max-w-[94%] rounded-xl px-3 py-2.5 text-[13px] leading-5", message.role === "user" ? "rounded-tr-sm bg-[#16467a] text-white" : "rounded-tl-sm bg-[#edf4fb] text-[#10263c]")}>
            <p className="whitespace-pre-wrap break-words">{message.text}</p>
            {message.caseIds?.map((caseId) => {
              const item = cases.find((candidate) => candidate.id === caseId);
              return item && <button key={caseId} type="button" onClick={() => onCaseSelect(item, message)} className="mt-2 block w-full rounded-md border border-[#cbdced] bg-white px-2.5 py-2 text-left text-xs font-semibold text-[#174778] hover:bg-[#f7faff]">
                <span className="block break-words">{item.client} · {item.id}</span>
                <span className="mt-0.5 block break-words text-[11px] font-normal text-slate-600">{item.type} · {item.status}</span>
              </button>;
            })}
            {message.action === "deadlines" && <button type="button" onClick={onOpenAgenda} className={cn(caseSecondaryButton, "mt-2")}>Ver plazos y alertas</button>}
          </div>
        </div>)}
      </div>
      {!messages.length && <div aria-label="Acciones del asistente" role="group" className="mt-3 flex flex-wrap gap-2">
        {shortcuts.map(({ label, onSelect }) => <button type="button" key={label} onClick={() => {
          onSelect();
          input.current?.focus({ preventScroll: true });
        }} className={cn(caseSecondaryButton, "rounded-full")}>{label}</button>)}
      </div>}
      {children}
    </div>

    {caseActions && <div role="group" aria-label={`Acciones para ${caseActions.name}`} className="flex shrink-0 flex-wrap gap-1.5 border-t border-slate-200 bg-white px-3.5 py-2">
      <button type="button" onClick={() => caseActions.onSelect("note")} className={caseSecondaryButton}>Anotar</button>
      <button type="button" onClick={() => caseActions.onSelect("task")} className={caseSecondaryButton}>Tarea</button>
      <button type="button" onClick={() => caseActions.onSelect("reminder")} className={caseSecondaryButton}>Recordatorio</button>
      {onAttach && <button type="button" onClick={() => caseActions.onSelect("document")} className={caseSecondaryButton}>Documento</button>}
    </div>}
    <form onSubmit={onSubmit} className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white px-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
      {onAttach && <button type="button" aria-label="Adjuntar documento" title="Adjuntar documento" onClick={onAttach} className="inline-flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-[#174778] hover:bg-[#edf5fe] focus-visible:outline-2 focus-visible:outline-[#16467a]">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21.4 11.6 12.2 20.8a5 5 0 0 1-7.1-7.1l10-10a3.3 3.3 0 0 1 4.7 4.7l-10 10a1.6 1.6 0 0 1-2.2-2.2l9.2-9.2" /></svg>
      </button>}
      <label className="sr-only" htmlFor="assistant-case-search">Escribe una solicitud</label>
      <textarea ref={input} id="assistant-case-search" rows={1} enterKeyHint="send" value={query} onChange={(event) => onQueryChange(event.target.value)} onKeyDown={(event) => {
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
        event.preventDefault();
        if (query.trim()) event.currentTarget.form?.requestSubmit();
      }} className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-[20px] border border-slate-300 px-3 py-2.5 text-base text-[#10263c] outline-none [field-sizing:content] placeholder:text-slate-500 focus:border-[#38689b] focus:ring-2 focus:ring-[#dbeafe] sm:text-[13px]" placeholder="Escribe tu solicitud…" />
      <button type="submit" disabled={!query.trim()} className={cn(casePrimaryButton, "min-h-11 rounded-full")}>Enviar</button>
    </form>
  </section>;
}
