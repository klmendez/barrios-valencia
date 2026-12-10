"use client";

import Link from "next/link";
import Image from "next/image";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { amountValue, formatCaseAmount, formatCOP, hasDocumentedOpenStatus, outstandingFeeBalance, summarizeCaseFinance } from "@/lib/platform-analytics";
import { answerAssistantAgenda, answerAssistantCase, answerAssistantStatistics, caseQuestionTopic, findAssistantCases, hasCaseReference, type AssistantCaseTopic, type AssistantData } from "@/lib/assistant-case-data";
import { assistantDateLabel, assistantToday } from "@/lib/assistant-dates";
import { assistantEntryRequest, entryLabels, entryUsesSelectedCase, type AssistantEntryDraft, type AssistantEntryRequest } from "@/lib/assistant-entries";
import { caseIntakeMessage, intakeCounterparties, intakeDuplicate, invalidOrMissingCaseFields, looksLikeCaseIntake, patchCaseIntake, readCaseIntake, type IntakeDraft } from "@/lib/assistant-intake";
import { addDriveDocument, addDriveDocumentToCase, googleDriveFolderId, type CaseDocumentCommit } from "@/lib/platform-drive-documents";
import { caseHasEventOnDate, caseMatchesOwner, caseMatchesQuery, latestAnnotationDate, sortCasesByLatestAnnotation } from "@/lib/platform-filters";
import { type CalendarAlertRecord, type CaseAnnotation, type CaseHistoryEntry, type CaseRecord, type CustomCaseField, type DeletedCaseRecord, type DocumentRecord, type PaymentRecord, type PlatformSnapshot, type TaskRecord } from "@/lib/platform-types";
import { moveCaseColumn, resolveCaseColumnOrder } from "@/lib/platform-case-columns";
import { archiveDeletedCase, caseActivity } from "@/lib/platform-case-deletion";
import { initialCounterparties, initialDocumentCategories, initialPlatformSnapshot, initialProcessTypes, initialStatusColors, initialStatuses } from "@/lib/platform-defaults";
import { readPlatformSnapshot } from "@/lib/platform-storage";
import { resolveCaseType, unspecifiedCaseType } from "@/lib/case-type-catalog";
import { normalizeClientEmail, normalizeClientNationalId } from "@/lib/client-contact";
import { assignmentDeadline, displayPlatformPerson, juanAssignment, juanOwner } from "@/lib/platform-assigned-tasks";
import { caseFollowUps, isScheduledFollowUp } from "@/lib/platform-follow-up";
import { caseCounterparties, counterpartyKey, counterpartyLabel } from "@/lib/case-counterparties.mjs";
import { CounterpartyPicker } from "./CounterpartyPicker";
import { caseStages as registerStages, primaryCaseStage } from "@/lib/case-presentation";
import { filingNumbers, normalizeCaseCity } from "@/lib/case-filing.mjs";
import { groupCasesByClient } from "@/lib/platform-client-groups";
import { CasePriorityButton } from "./CasePriorityButton";
import { CaseDetailPanel, type CaseDetailTab } from "./CaseDetailPanel";
import { CaseProperties } from "./CaseProperties";
import { CaseDocuments } from "./CaseDocuments";
import { CaseContactDetails } from "./CaseContactDetails";
import { CaseFacts, CaseFormActions, CaseSection, caseField, caseLabel, casePrimaryButton, caseSecondaryButton } from "./CaseSection";
import { SessionAvatar, SidebarAssistant, type AssistantMessage } from "./SidebarAssistant";
import { AssistantEntryForm, type AssistantEntryValues } from "./AssistantEntryForm";
import { AssistantCaseForm } from "./AssistantCaseForm";
import { CaseDriveUpload } from "./CaseDriveUpload";
import { HistoryLaborPassword } from "./HistoryLaborPassword";
import { PageControls } from "./PageControls";
import { visibleCaseText } from "@/lib/case-text";
import { ConfigurationPanel } from "./ConfigurationPanel";
import { CaseListTable } from "./CaseListTable";
import { DistributionPie } from "./DistributionPie";
import { AdditionalPhones } from "./AdditionalPhones";
import { type CaseUpdateField, explanationForCaseDraft, isBulkCaseRequest, isClarificationRequest, isCreateCaseRequest, isFullPaymentMessage, isUpdateCaseRequest, normalizeAssistantText, parseCaseUpdate } from "@/lib/guided-assistant";

type SectionId =
  | "inicio"
  | "clientes"
  | "casos"
  | "tareas"
  | "calendario"
  | "documentos"
  | "pagos"
  | "estadisticas"
  | "actividad"
  | "configuracion";

type AssistantUpdateDraft = { caseId?: string; field?: CaseUpdateField; value?: string; paymentIntent?: boolean };
const assistantUpdateLabels: Record<CaseUpdateField, string> = { status: "Estado", owner: "Responsable", phone: "Celular", email: "Correo", counterparty: "Contrapartes", type: "Tipo de proceso", note: "Nota", clientCity: "Ciudad del cliente", filingCity: "Ciudad del trámite", filings: "Radicación" };

const commonTaskTitles = ["Presentar demanda", "Preparar demanda", "Revisar expediente", "Solicitar documentos", "Radicar recurso", "Verificar respuesta", "Preparar audiencia", "Contactar al cliente"];
const seededDemoCaseIds = new Set(["BV-001", "BV-002", "BV-003", "BV-004", "BV-005"]);
const showPaymentBalance = (balance: number | null) => balance === null ? "Por definir" : formatCOP(balance);
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const displayDate = (date: string) => date.split("-").reverse().join("/");
const pageSize = 25;

const iconPaths: Record<SectionId | "menu" | "close" | "chevron", string> = {
  inicio: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3V10.5Z",
  clientes: "M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  casos: "M10 6h4l2 2h5v13H3V6h7ZM3 11h18",
  tareas: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  calendario: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v15H3V6a2 2 0 0 1 2-2Z",
  documentos: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6ZM14 2v6h6M8 13h8M8 17h8M8 9h2",
  pagos: "M3 6h18v12H3V6ZM3 10h18M7 15h4",
  estadisticas: "M4 19V5M4 19h17M8 16v-5M13 16V8M18 16v-9",
  actividad: "M22 12h-4l-3 7-6-14-3 7H2",
  configuracion: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.65 1.65 0 0 0 15 19.4a1.65 1.65 0 0 0-1 .6 1.65 1.65 0 0 0-.33 1.82V22a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 8.6 20a1.65 1.65 0 0 0-1.82-.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-.6-1 1.65 1.65 0 0 0-1.82-.33H2a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4 8.6a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 8.6 4a1.65 1.65 0 0 0 1-.6 1.65 1.65 0 0 0 .33-1.82V2a2 2 0 1 1 4 0v.09A1.65 1.65 0 0 0 15.4 4a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20 8.6a1.65 1.65 0 0 0 .6 1 1.65 1.65 0 0 0 1.82.33H22a2 2 0 1 1 0 4h-.09A1.65 1.65 0 0 0 20 15.4Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M18 6 6 18M6 6l12 12",
  chevron: "M9 18l6-6-6-6",
};

function Icon({ name, className }: { name: keyof typeof iconPaths; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={iconPaths[name]} />
    </svg>
  );
}

const menuItems: { id: SectionId; label: string }[] = [
  { id: "inicio", label: "Inicio" },
  { id: "clientes", label: "Clientes" },
  { id: "casos", label: "Casos" },
  { id: "tareas", label: "Tareas" },
  { id: "calendario", label: "Calendario" },
  { id: "documentos", label: "Documentos" },
  { id: "pagos", label: "Pagos" },
  { id: "estadisticas", label: "Estadísticas" },
  { id: "actividad", label: "Actividad" },
  { id: "configuracion", label: "Configuración" },
];

const copy: Record<SectionId, { eyebrow: string; title: string; description: string; action: string }> = {
  inicio: { eyebrow: "Panel general", title: "Inicio", description: "Resumen operativo de vencimientos, alertas, casos activos y movimiento del equipo.", action: "Nueva alerta" },
  clientes: { eyebrow: "Directorio", title: "Clientes", description: "Personas registradas, contacto, documentos base y expedientes asociados.", action: "Nuevo cliente" },
  casos: { eyebrow: "Expedientes", title: "Casos", description: "Procesos juridicos con responsable, contraparte, estado, vencimiento y honorarios.", action: "Nuevo caso" },
  tareas: { eyebrow: "Trabajo pendiente", title: "Tareas", description: "Pendientes asignados por usuario, prioridad, caso relacionado y fecha limite.", action: "Nueva tarea" },
  calendario: { eyebrow: "Agenda juridica", title: "Calendario", description: "Audiencias, vencimientos, llamadas y revisiones programadas.", action: "Nuevo evento" },
  documentos: { eyebrow: "Drive y expediente", title: "Documentos", description: "Carpetas, archivos individuales, categorias y usuario que agrego cada documento.", action: "Agregar enlace" },
  pagos: { eyebrow: "Honorarios", title: "Pagos", description: "Honorarios pactados, abonos registrados, saldos y casos pendientes de pago.", action: "Registrar pago" },
  estadisticas: { eyebrow: "Indicadores", title: "Estadísticas", description: "Casos, honorarios y recaudo por tipo, contraparte, estado y responsable.", action: "Exportar informe" },
  actividad: { eyebrow: "Auditoria", title: "Actividad", description: "Historial ineditable de cambios con usuario, fecha, accion y valores modificados.", action: "Filtrar historial" },
  configuracion: { eyebrow: "Administracion", title: "Configuración", description: "Catálogos de expedientes y documentos, colores de estado y usuario activo.", action: "Crear categoria" },
};

export function PlatformWorkspace({ cloudSnapshot, onCloudSave, signedInUser, onSignOut, onDriveUpload, onDriveDownload }: {
  cloudSnapshot?: PlatformSnapshot;
  onCloudSave?: (snapshot: PlatformSnapshot) => void;
  signedInUser?: string;
  onSignOut?: () => void;
  onDriveUpload?: (caseId: string, file: File, category: string) => Promise<CaseDocumentCommit>;
  onDriveDownload?: (document: DocumentRecord) => Promise<void>;
}) {
  const [activeSection, setActiveSection] = useState<SectionId>("casos");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Todos");
  const [caseStatusFilter, setCaseStatusFilter] = useState("");
  const [caseTypeFilter, setCaseTypeFilter] = useState("");
  const [listPage, setListPage] = useState({ key: "", index: 0 });
  const [caseFormError, setCaseFormError] = useState("");
  const [annotationOrder, setAnnotationOrder] = useState<"recent" | "oldest">("recent");
  const [homeDrilldownScope, setHomeDrilldownScope] = useState<string | null>(null);
  const [caseRecords, setCaseRecords] = useState<CaseRecord[]>(cloudSnapshot?.cases ?? []);
  const [caseFields, setCaseFields] = useState<CustomCaseField[]>(cloudSnapshot?.caseFields ?? []);
  const [caseColumnOrder, setCaseColumnOrder] = useState<string[]>(cloudSnapshot?.caseColumnOrder ?? []);
  const [deletedCases, setDeletedCases] = useState<DeletedCaseRecord[]>(cloudSnapshot?.deletedCases ?? []);
  const [statuses, setStatuses] = useState(cloudSnapshot?.statuses ?? initialStatuses);
  const [processTypes, setProcessTypes] = useState(cloudSnapshot?.processTypes ?? initialProcessTypes);
  const [statusColors, setStatusColors] = useState(cloudSnapshot?.statusColors ?? initialStatusColors);
  const [tasks, setTasks] = useState<TaskRecord[]>(cloudSnapshot?.tasks ?? []);
  const [alerts, setAlerts] = useState<CalendarAlertRecord[]>(cloudSnapshot?.alerts ?? []);
  const [payments, setPayments] = useState<PaymentRecord[]>(cloudSnapshot?.payments ?? []);
  const [documents, setDocuments] = useState<DocumentRecord[]>(cloudSnapshot?.documents ?? []);
  const [counterparties, setCounterparties] = useState(cloudSnapshot?.counterparties ?? initialCounterparties);
  const [documentCategories, setDocumentCategories] = useState(cloudSnapshot?.documentCategories ?? initialDocumentCategories);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ caseId: "", amount: "", date: localDateKey(new Date()), note: "" });
  const [calendarMonth, setCalendarMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [calendarSelectedDate, setCalendarSelectedDate] = useState(localDateKey(new Date()));
  const [storageReady, setStorageReady] = useState(Boolean(cloudSnapshot));
  const [storageError, setStorageError] = useState("");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const deepLinkHandledRef = useRef(false);
  const [deleteCaseId, setDeleteCaseId] = useState<string | null>(null);
  const [caseTab, setCaseTab] = useState<CaseDetailTab>("Propiedades");
  const [deadlineEditorCase, setDeadlineEditorCase] = useState<string | null>(null);
  const [caseView, setCaseView] = useState("Lista");
  const [stageTab, setStageTab] = useState("Todas");
  const [showNewCase, setShowNewCase] = useState(false);
  const [showNewTask, setShowNewTask] = useState(false);
  const [showCalendarAlert, setShowCalendarAlert] = useState(false);
  const [calendarAlertDraft, setCalendarAlertDraft] = useState({ caseId: "", title: "", owner: "", time: "", url: "" });
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuery, setAssistantQuery] = useState("");
  const [assistantCaseDraft, setAssistantCaseDraft] = useState<IntakeDraft | null>(null);
  const [assistantUpdateDraft, setAssistantUpdateDraft] = useState<AssistantUpdateDraft | null>(null);
  const [assistantPaymentDraft, setAssistantPaymentDraft] = useState<{ caseId: string; date: string } | null>(null);
  const [assistantEntryDraft, setAssistantEntryDraft] = useState<AssistantEntryDraft | null>(null);
  const [assistantCaseContext, setAssistantCaseContext] = useState<string | null>(null);
  const [assistantLookupTopic, setAssistantLookupTopic] = useState<AssistantCaseTopic | null>(null);
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([]);
  const fixedCaseScrollRef = useRef<HTMLDivElement>(null);
  const assistantLauncher = useRef<HTMLButtonElement>(null);
  const [caseTableWidth, setCaseTableWidth] = useState(1450);
  const [addStatusOpen, setAddStatusOpen] = useState(false);
  const [statusDraft, setStatusDraft] = useState("");
  const [statusDraftColor, setStatusDraftColor] = useState("#dbeafe");
  const [localUser, setLocalUser] = useState("Luis Hernando Barrios");
  const activeUser = signedInUser ?? localUser;
  const sessionName = displayPlatformPerson(activeUser);
  const [processTypeDraft, setProcessTypeDraft] = useState("");
  const [newCaseSubject, setNewCaseSubject] = useState("");
  const [newCase, setNewCase] = useState({ client: "", clientCity: "", filingCity: "", filingNumber: "", stage: "Expediente", nationalId: "", phone: "", email: "", relativeName: "", relativePhone: "", relativeRelationship: "", counterparty: [] as string[], type: initialProcessTypes[0], status: "Prospecto", owner: "Juan Valencia" });
  const [newCaseCustomValues, setNewCaseCustomValues] = useState<Record<string, string>>({});
  const [newTask, setNewTask] = useState({ title: "", caseId: "", owner: "Juan Valencia", priority: "Media" as TaskRecord["priority"], dueDate: "", dueTime: "" });

  /* eslint-disable react-hooks/set-state-in-effect -- Restore browser-only storage after the first client render. */
  useEffect(() => {
    if (cloudSnapshot) return;
    try {
      const saved = window.localStorage.getItem("bv-platform-cases-v1");
      if (saved) {
        const parsed = readPlatformSnapshot(JSON.parse(saved), initialPlatformSnapshot);
        if (parsed.cases) setCaseRecords(parsed.cases.filter((item) => !seededDemoCaseIds.has(item.id)));
        setCaseFields(parsed.caseFields);
        setCaseColumnOrder(parsed.caseColumnOrder);
        setDeletedCases(parsed.deletedCases);
        if (parsed.statuses?.length) setStatuses(parsed.statuses);
        if (parsed.statusColors) setStatusColors({ ...initialStatusColors, ...parsed.statusColors });
        if (parsed.tasks) setTasks(parsed.tasks.filter((item) => !seededDemoCaseIds.has(item.caseId)));
        if (parsed.alerts) setAlerts(parsed.alerts.filter((item) => !seededDemoCaseIds.has(item.caseId)));
        if (parsed.processTypes?.length) setProcessTypes(parsed.processTypes);
        if (parsed.payments) setPayments(parsed.payments.filter((item) => !seededDemoCaseIds.has(item.caseId)));
        if (parsed.documents) setDocuments(parsed.documents.filter((item) => !seededDemoCaseIds.has(item.caseId)));
        if (parsed.counterparties?.length) setCounterparties(parsed.counterparties);
        if (parsed.documentCategories?.length) setDocumentCategories(parsed.documentCategories);
      }
    } catch {
      setStorageError("No se pudieron leer los datos guardados. No se sobrescribirá la copia de este navegador.");
      return;
    }
    setStorageReady(true);
  }, [cloudSnapshot]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- Report failures from the browser storage write. */
  useEffect(() => {
    if (!storageReady) return;
    const snapshot: PlatformSnapshot = { cases: caseRecords, caseFields, caseColumnOrder, deletedCases, statuses, statusColors, tasks, alerts, processTypes, payments, documents, counterparties, documentCategories };
    if (cloudSnapshot) {
      onCloudSave?.(snapshot);
      return;
    }
    try {
      window.localStorage.setItem("bv-platform-cases-v1", JSON.stringify(snapshot));
      setStorageError("");
    } catch {
      setStorageError("No se pudieron guardar los cambios en este navegador. Descarga una copia de seguridad antes de cerrar la página.");
    }
  }, [caseRecords, caseFields, caseColumnOrder, deletedCases, statuses, statusColors, tasks, alerts, processTypes, payments, documents, counterparties, documentCategories, storageReady, cloudSnapshot, onCloudSave]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- Open a linked case after the saved cases are available. */
  useEffect(() => {
    if (!storageReady || deepLinkHandledRef.current) return;
    deepLinkHandledRef.current = true;
    const caseId = new URLSearchParams(window.location.search).get("caso");
    if (caseId && caseRecords.some((item) => item.id === caseId)) {
      setSelectedCaseId(caseId);
      setCaseTab("Propiedades");
    }
  }, [storageReady, caseRecords]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const active = copy[activeSection];
  const selectedCase = caseRecords.find((item) => item.id === selectedCaseId) ?? null;
  const casePendingDeletion = caseRecords.find((item) => item.id === deleteCaseId) ?? null;
  const resolvedCaseColumnOrder = resolveCaseColumnOrder(caseColumnOrder, caseFields.map((field) => field.id));
  const assistantUpdateCase = caseRecords.find((item) => item.id === assistantUpdateDraft?.caseId) ?? null;
  const assistantPaymentCase = caseRecords.find((item) => item.id === assistantPaymentDraft?.caseId) ?? null;
  const assistantEntryCase = caseRecords.find((item) => item.id === assistantEntryDraft?.caseId);
  const assistantCurrentCase = caseRecords.find((item) => item.id === assistantCaseContext);
  const assistantIntakeDuplicate = assistantCaseDraft ? intakeDuplicate(assistantCaseDraft, caseRecords) : undefined;
  const assistantPaymentBalance = assistantPaymentCase ? Math.max(0, amountValue(assistantPaymentCase.fees) - amountValue(assistantPaymentCase.paid)) : 0;
  const todayKey = localDateKey(new Date());
  const today = new Date(todayKey + "T00:00:00");
  const followUps = caseFollowUps({ cases: caseRecords, tasks, alerts }, todayKey);
  const matchesOwner = (item: CaseRecord, value: string) => caseMatchesOwner(item, value);
  const matchesCaseQuery = (item: CaseRecord) => caseMatchesQuery(item, query);
  const hasCaseEventToday = (item: CaseRecord) => caseHasEventOnDate(item, payments, todayKey) || (followUps.get(item.id) ?? []).some((reason) => reason.date === todayKey);
  const matchesHomeOwner = (item: CaseRecord, owner: string) => matchesOwner(item, owner) || tasks.some((task) => task.caseId === item.id && !task.done && task.owner.startsWith(owner));
  const matchesOwnerFilter = (item: CaseRecord) => !["Juan", "Luis"].includes(filter) || matchesOwner(item, filter);
  const scopedCases = caseRecords.filter((item) => matchesCaseQuery(item) && (matchesOwnerFilter(item) || activeSection === "inicio" && matchesHomeOwner(item, filter)) && (filter !== "Hoy" || hasCaseEventToday(item)));
  const homeMatches = (item: CaseRecord, selection: string) => {
    const reasons = followUps.get(item.id) ?? [];
    if (selection === "Inicio: atención") return reasons.length > 0;
    if (selection === "Inicio: vencimiento") return reasons.some(isScheduledFollowUp);
    if (selection === "Inicio: respuesta") return item.status === "Esperando respuesta";
    return selection === "Inicio: recordatorio" && reasons.some((reason) => reason.kind === "recordatorio" && reason.date === todayKey);
  };
  const homeMetrics = [
    { label: "Casos con pendientes", filter: "Inicio: atención", color: "border-t-blue-500 bg-blue-50 text-blue-950 hover:bg-blue-100" },
    { label: "Plazos y alertas hasta 7 días", filter: "Inicio: vencimiento", color: "border-t-amber-500 bg-amber-50 text-amber-950 hover:bg-amber-100" },
    { label: "Esperando respuesta", filter: "Inicio: respuesta", color: "border-t-violet-500 bg-violet-50 text-violet-950 hover:bg-violet-100" },
    { label: "Recordatorios de hoy", filter: "Inicio: recordatorio", color: "border-t-emerald-500 bg-emerald-50 text-emerald-950 hover:bg-emerald-100" },
  ].map((metric) => ({ ...metric, count: scopedCases.filter((item) => homeMatches(item, metric.filter)).length }));
  const displayHomeCases = scopedCases.filter((item) => followUps.has(item.id))
    .sort((a, b) => (followUps.get(a.id)?.[0]?.date || "9999").localeCompare(followUps.get(b.id)?.[0]?.date || "9999"));
  const annotationDates = new Map(caseRecords.map((item) => [item.id, latestAnnotationDate(item.annotations, todayKey)]));
  const clientGroups = groupCasesByClient(caseRecords, annotationDates);
  const assistantData: AssistantData = {
    cases: caseRecords, tasks, alerts, payments, documents, today: assistantToday(), user: activeUser,
    clientKey: (caseId) => clientGroups.get(caseId)?.primary.id ?? caseId,
  };
  const selectedClientGroup = selectedCase ? clientGroups.get(selectedCase.id) : undefined;
  const filteredCases = caseRecords.filter((item) => {
    if (stageTab !== "Todas" && primaryCaseStage(clientGroups.get(item.id)?.primary ?? item) !== stageTab) return false;
    const matchesView = ["Lista", "Tablero", "Estadisticas"].includes(caseView) || (caseView === "Prospectos" && item.status === "Prospecto") || (caseView === "Cerrados" && item.status === "Cerrado") || (caseView === "Pagados" && amountValue(item.fees) > 0 && amountValue(item.paid) >= amountValue(item.fees));
    const matchesFilter = filter === "Todos" || (filter.startsWith("Inicio:") ? homeMatches(item, filter) : matchesOwner(item, filter));
    const missingField = filter === "Sin cédula" ? !item.nationalId : filter === "Sin contraparte" ? caseCounterparties(item.counterparty).length === 0 : matchesFilter;


    const matchesHomeScope = !homeDrilldownScope || (homeDrilldownScope === "Hoy" ? hasCaseEventToday(item) : matchesHomeOwner(item, homeDrilldownScope));
    return matchesCaseQuery(item) && matchesView && matchesHomeScope && missingField
      && (!caseStatusFilter || item.status === caseStatusFilter)
      && (caseView === "Estadisticas" || !caseTypeFilter || (item.type || unspecifiedCaseType) === caseTypeFilter);
  });
  const matchingCases = sortCasesByLatestAnnotation(filteredCases, annotationDates, annotationOrder);
  const onePerClient = new Map<string, CaseRecord>();
  for (const item of matchingCases) {
    const primary = clientGroups.get(item.id)?.primary ?? item;
    if (!onePerClient.has(primary.id) || item.id === primary.id) onePerClient.set(primary.id, item);
  }
  const visibleCases = caseView === "Estadisticas" ? matchingCases : sortCasesByLatestAnnotation([...onePerClient.values()], annotationDates, annotationOrder)
    .sort((a, b) => Number(Boolean(clientGroups.get(b.id)?.priority)) - Number(Boolean(clientGroups.get(a.id)?.priority)));
  const recentCases = activeSection === "inicio"
    ? sortCasesByLatestAnnotation(scopedCases.filter((item) => annotationDates.get(item.id)), annotationDates).slice(0, 5)
    : [];
  const availableCaseStatuses = [...new Set([...statuses, ...caseRecords.map((item) => item.status)])].filter(Boolean);
  const availableCaseTypes = [...new Set(caseRecords.map((item) => item.type || unspecifiedCaseType))].sort((a, b) => a.localeCompare(b, "es"));
  const visibleCaseTypes = summarizeCaseFinance(visibleCases, [], "type")
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
  const caseStages = new Map<string, number>();
  for (const item of visibleCases) {
    const stage = item.customValues?.local_tipo?.trim() || "Sin etapa documentada";
    caseStages.set(stage, (caseStages.get(stage) ?? 0) + 1);
  }
  const clientDirectoryKeys = new Set<string>();
  const clients = scopedCases.filter((item) => {
    if (filter === "Activo" && !hasDocumentedOpenStatus(item.status) || filter === "Sin cédula" && item.nationalId) return false;
    const key = clientGroups.get(item.id)?.primary.id ?? item.id;
    if (clientDirectoryKeys.has(key)) return false;
    clientDirectoryKeys.add(key);
    return true;
  });
  const documentCases = caseRecords.filter((item) => {
    const caseDocuments = documents.filter((document) => document.caseId === item.id);
    const hasDocuments = Boolean(item.driveUrl || caseDocuments.length);
    const matchesDocumentQuery = caseDocuments.some((document) => `${document.name} ${document.category}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    return (matchesCaseQuery(item) || matchesDocumentQuery) && matchesOwnerFilter(item)
      && (filter !== "Con documentos" || hasDocuments) && (filter !== "Sin documentos" || !hasDocuments);
  });
  const latestPaymentDates = new Map<string, string>();
  for (const payment of payments) {
    if (payment.date > (latestPaymentDates.get(payment.caseId) ?? "")) latestPaymentDates.set(payment.caseId, payment.date);
  }
  const paymentCases = scopedCases.filter((item) => {
    const balance = outstandingFeeBalance(item.fees, item.paid);
    if (filter === "Con abonos") return amountValue(item.paid) > 0;
    if (filter === "Pendientes") return balance !== null && balance > 0;
    if (filter === "Pagados") return amountValue(item.fees) > 0 && balance === 0;
    if (filter === "Sin honorarios") return balance === null;
    return true;
  }).sort((a, b) => (latestPaymentDates.get(b.id) ?? "").localeCompare(latestPaymentDates.get(a.id) ?? ""));
  const paymentBalances = paymentCases.map((item) => outstandingFeeBalance(item.fees, item.paid)).filter((balance) => balance !== null);
  const statisticsCases = scopedCases.filter((item) => filter !== "Hoy" || hasCaseEventToday(item));
  const statistics = (() => {
    const open = statisticsCases.filter((item) => hasDocumentedOpenStatus(item.status));
    const paid = statisticsCases.reduce((sum, item) => sum + amountValue(item.paid), 0);
    const fees = statisticsCases.reduce((sum, item) => sum + amountValue(item.fees), 0);
    const statusCounts = [...new Set([...statuses, ...statisticsCases.map((item) => item.status)])].map((status) => ({ status, count: statisticsCases.filter((item) => item.status === status).length, color: statusColors[status] ?? "#cbd5e1" })).filter((item) => item.count > 0);
    const typeFinance = summarizeCaseFinance(statisticsCases, payments, "type");
    const counterpartyFinance = summarizeCaseFinance(statisticsCases, payments, "counterparty");
    const owners = ["Juan Valencia", "Luis Hernando Barrios"].map((owner) => ({ owner, count: open.filter((item) => item.owners.includes(owner)).length }));
    const finance = statisticsCases.filter((item) => amountValue(item.fees) > 0 || amountValue(item.paid) > 0).map((item) => ({ id: item.id, name: item.client, type: item.type, fees: amountValue(item.fees), paid: amountValue(item.paid), balance: outstandingFeeBalance(item.fees, item.paid) })).sort((a, b) => b.paid - a.paid);
    const gradient = statusCounts.map((item, index) => {
      const start = statusCounts.slice(0, index).reduce((sum, previous) => sum + (statisticsCases.length ? previous.count / statisticsCases.length * 100 : 0), 0);
      const end = start + (statisticsCases.length ? item.count / statisticsCases.length * 100 : 0);
      return `${item.color} ${start}% ${end}%`;
    }).join(", ");
    return { open: open.length, paid, fees, statusCounts, typeFinance, counterpartyFinance, owners, finance, gradient };
  })();
  const visibleTasks = tasks.filter((task) => {
    const linkedCase = caseRecords.find((item) => item.id === task.caseId);
    const matchesQuery = `${task.title} ${displayPlatformPerson(task.owner)} ${linkedCase?.client ?? ""} ${linkedCase?.type ?? ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    const matchesFilter = filter === "Todos" || task.owner.startsWith(filter) || (filter === "Hoy" && task.dueDate === todayKey);
    return matchesQuery && matchesFilter;
  });
  const taskTitleOptions = [...new Set([...commonTaskTitles, ...tasks.map((task) => task.title)].filter(Boolean))];
  const findAssistantUpdateCases = (message: string) => {
    const direct = findAssistantCases(caseRecords, message);
    if (direct.length) return direct.slice(0, 6);
    const withoutValues = [...statuses, ...processTypes, ...counterparties].reduce((value, option) => value.replace(normalizeAssistantText(option), " "), normalizeAssistantText(message));
    return findAssistantCases(caseRecords, withoutValues.replace(/\b(?:acutalizar|acutaliza|actulizar|actuliza|juan|luis)\b/g, " ")).slice(0, 6);
  };

  const assistantReply = (text: string, extra?: Omit<AssistantMessage, "role" | "text">) =>
    setAssistantMessages((current) => [...current, { role: "assistant", text, ...extra }]);

  const showAssistantCase = (item: CaseRecord, topic: AssistantCaseTopic, question: string) => {
    setAssistantCaseContext(item.id);
    setAssistantLookupTopic(null);
    assistantReply(answerAssistantCase(item, topic, assistantData, question), { caseIds: [item.id] });
  };

  const proposeAssistantEntry = (draft: AssistantEntryDraft, candidates: CaseRecord[]) => {
    const item = candidates.length === 1 ? candidates[0] : undefined;
    setAssistantEntryDraft({ ...draft, caseId: item?.id });
    if (item) {
      setAssistantCaseContext(item.id);
      assistantReply(draft.kind === "document"
        ? `Selecciona los archivos que quieres subir al expediente de ${item.client} · ${item.id}.`
        : `Revisa la ${draft.kind === "note" ? "anotación" : draft.kind === "task" ? "tarea" : "información del recordatorio"} de ${item.client} antes de guardar.`);
    } else {
      const text = candidates.length ? `Encontré ${candidates.length} expedientes. Elige en cuál quieres guardar el registro.` : "¿De qué expediente? Escribe el nombre, el apellido, la cédula o el número BV.";
      assistantReply(text, { caseIds: candidates.slice(0, 6).map((row) => row.id), caseAction: { kind: "entry", draftId: draft.id } });
    }
  };

  const beginAssistantEntry = (request: AssistantEntryRequest, caseId?: string) => {
    if (request.kind === "document" && !onDriveUpload) {
      assistantReply("Inicia sesión en la plataforma para subir documentos a Drive.");
      return;
    }
    const targetId = caseId ?? (entryUsesSelectedCase(request.lookup) ? assistantCaseContext : null);
    const cases = targetId ? caseRecords.filter((item) => item.id === targetId) : findAssistantCases(caseRecords, request.lookup);
    setAssistantCaseDraft(null);
    setAssistantUpdateDraft(null);
    setAssistantPaymentDraft(null);
    setAssistantLookupTopic(null);
    proposeAssistantEntry({ ...request, id: window.crypto.randomUUID() }, cases);
  };

  const assistantEntryShortcut = (kind: AssistantEntryDraft["kind"]) => {
    beginAssistantEntry({ kind, lookup: entryLabels[kind], text: "", date: kind === "note" ? assistantData.today : "", time: "" });
  };

  const consultAssistant = (text: string) => {
    const topic = caseQuestionTopic(text);
    const normalized = normalizeAssistantText(text);
    const cases = findAssistantCases(caseRecords, text);
    const previous = caseRecords.find((item) => item.id === assistantCaseContext);
    const explicit = hasCaseReference(text);
    const team = /\b(?:tenemos|tienen|hemos|nuestros|equipo|mis casos|a mi cargo|ningun cliente)\b/.test(normalized);
    const count = /\b(?:cuantos|cuantas|numero de|cantidad de|total de)\b/.test(normalized);
    const caseCount = count && /\b(?:casos|expedientes)\b/.test(normalized);
    const teamCount = caseCount && /\b(?:juan|jp|luis)\b/.test(normalized) && !/\d{5,}|\bbv\s*[- ]/.test(normalized);
    const group = /\b(?:estadis?ticas?|distribucion|indicadores|(?:por|en cada|de cada) (?:tipo|estado|contraparte|responsable|abogado|etapa|pestana|ciudad))\b/.test(normalized);
    const scopedStats = caseCount && cases.length && !teamCount && !group ? { ...assistantData, cases } : assistantData;
    const stats = answerAssistantStatistics(text, scopedStats);
    if (stats && (group || team || teamCount || caseCount || !cases.length && (!previous || explicit || !topic))) {
      setAssistantLookupTopic(null);
      assistantReply(stats);
      return true;
    }
    if (cases.length === 1) {
      showAssistantCase(cases[0], topic ?? assistantLookupTopic ?? "progress", text);
      return true;
    }
    if (cases.length > 1) {
      const requested = topic ?? assistantLookupTopic ?? "progress";
      setAssistantCaseContext(null);
      setAssistantLookupTopic(requested);
      assistantReply(`Encontré ${cases.length} expedientes. Elige uno para consultar sus datos${cases.length > 6 ? " o escribe un nombre más completo" : ""}.`, {
        caseIds: cases.slice(0, 6).map((item) => item.id),
        caseAction: { kind: "answer", topic: requested, question: text },
      });
      return true;
    }
    if (topic === "agenda" || topic === "tasks" || topic === "reminders" || topic === "deadlines") {
      const collective = team || /\b(?:mis|mios|mias|tengo|general|hoy|manana|semana|de juan|de luis|proximos|cuant[oa]s?)\b/.test(normalized);
      if (!explicit || collective) {
        if (previous && !collective) showAssistantCase(previous, topic, text);
        else assistantReply(answerAssistantAgenda(text, assistantData).text, { action: "deadlines" });
        return true;
      }
    }
    if (topic && previous && !explicit && !assistantLookupTopic && !/\b(?:buscar|busca|otro|otra)\b/.test(normalized)) {
      showAssistantCase(previous, topic, text);
      return true;
    }
    if (stats) {
      assistantReply(stats);
      return true;
    }
    if (topic || assistantLookupTopic) {
      if (explicit) setAssistantCaseContext(null);
      setAssistantLookupTopic(topic ?? assistantLookupTopic ?? "progress");
      assistantReply(explicit ? "No encontré un expediente con ese dato. Prueba con el nombre completo, la cédula o el número BV." : "¿De qué expediente? Escribe el nombre, el apellido, la cédula o el número BV.");
      return true;
    }
    return false;
  };

  const prepareAssistantFullPayment = (item: CaseRecord) => {
    const fees = amountValue(item.fees);
    const balance = Math.max(0, fees - amountValue(item.paid));
    if (!fees) {
      setAssistantMessages((current) => [...current, { role: "assistant", text: `No puedo calcular el pago total de ${item.client} porque aún no tiene honorarios acordados. Abre su expediente y registra ese valor primero.`, caseIds: [item.id] }]);
      return;
    }
    if (!balance) {
      setAssistantUpdateDraft(null);
      setAssistantMessages((current) => [...current, { role: "assistant", text: `${item.client} ya figura con los honorarios totalmente pagados. No registré otro pago.`, caseIds: [item.id] }]);
      return;
    }
    setAssistantUpdateDraft(null);
    setAssistantPaymentDraft({ caseId: item.id, date: assistantData.today });
    setAssistantMessages((current) => [...current, { role: "assistant", text: `El saldo pendiente de ${item.client} es ${formatCOP(balance)}. Revisa el importe y la fecha antes de confirmar el pago total.` }]);
  };
  const sendAssistantMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = assistantQuery.trim();
    if (!text) return;
    const normalized = normalizeAssistantText(text);
    if (/\b(?:contrasena|clave)\s*(?:de\s+(?:la\s+)?)?(?:hl|historia laboral)\b/.test(normalized)) {
      setAssistantQuery("");
      setAssistantMessages((current) => [...current, { role: "assistant", text: "La contraseña HL se consulta y se actualiza en Datos del cliente, dentro del expediente." }]);
      return;
    }
    const isQuestion = /^\W*(?:cuant[oa]s?|que|cual(?:es)?|como|cuando|quien|en que|hay)\b/.test(normalized);
    const entry = assistantEntryRequest(text, assistantData.today);
    const intake = looksLikeCaseIntake(text);
    const caseCommand = /\b(?:crea(?:r|me)?|abr(?:e|ir)|nuevo|registrar|agregar)\s+(?:un\s+)?(?:caso|expediente)\b/.test(normalized);
    const createRequest = intake || !isQuestion && (!entry || caseCommand) && isCreateCaseRequest(text);
    const updateRequest = !createRequest && !isQuestion && isUpdateCaseRequest(text);
    const fullPaymentRequest = !createRequest && !isQuestion && !/[¿?]/.test(text) && isFullPaymentMessage(text);
    const bulkRequest = !intake && !caseCommand && createRequest && isBulkCaseRequest(text);
    setAssistantMessages((current) => [...current, { role: "user", text }]);
    setAssistantQuery("");
    if (assistantEntryDraft && /^\W*(?:cancelar|cancela|olvidalo|descartar)(?: el borrador)?\W*$/.test(normalized)) {
      setAssistantEntryDraft(null);
      assistantReply("Borrador descartado.");
      return;
    }
    if (entry && !createRequest) {
      beginAssistantEntry(entry);
      return;
    }
    if (assistantEntryDraft && !assistantEntryDraft.caseId && !isQuestion && !createRequest && !updateRequest && !fullPaymentRequest) {
      proposeAssistantEntry(assistantEntryDraft, findAssistantCases(caseRecords, text));
      return;
    }
    if (assistantCaseDraft && /^\W*(?:cancelar|cancela|olvidalo|descartar)(?: el borrador)?\W*$/.test(normalized)) {
      setAssistantCaseDraft(null);
      setAssistantMessages((current) => [...current, { role: "assistant", text: "Cancelé el borrador. No se creó ningún caso." }]);
    } else if (assistantUpdateDraft && /\b(cancelar|cancela|olvidalo|descartar)\b/.test(normalized)) {
      setAssistantUpdateDraft(null);
      setAssistantMessages((current) => [...current, { role: "assistant", text: "Cancelé el cambio. El expediente no se modificó." }]);
    } else if (assistantPaymentDraft && /\b(cancelar|cancela|olvidalo|descartar)\b/.test(normalized)) {
      setAssistantPaymentDraft(null);
      setAssistantMessages((current) => [...current, { role: "assistant", text: "Cancelé el registro. No se guardó ningún pago." }]);
    } else if (assistantPaymentDraft) {
      setAssistantMessages((current) => [...current, { role: "assistant", text: "Revisa la fecha y confirma el pago en el resumen, o escribe «cancelar»." }]);
    } else if (bulkRequest) {
      setAssistantCaseDraft(null);
      setAssistantMessages((current) => [...current, { role: "assistant", text: "La importación de Excel aún no está disponible. Por ahora puedes crear casos uno por uno. No se ha guardado ningún caso." }]);
    } else if (fullPaymentRequest && !assistantUpdateDraft) {
      setAssistantEntryDraft(null);
      const found = findAssistantUpdateCases(text);
      if (found.length === 1) prepareAssistantFullPayment(found[0]);
      else {
        setAssistantUpdateDraft({ paymentIntent: true });
        setAssistantMessages((current) => [...current, { role: "assistant", text: "¿De qué expediente se recibió el pago total? Escribe el nombre del cliente, la cédula o el número BV.", caseIds: found.map((item) => item.id), action: found.length ? "select-update" : undefined }]);
      }
    } else if (updateRequest && !assistantUpdateDraft) {
      setAssistantCaseDraft(null);
      setAssistantEntryDraft(null);
      const found = findAssistantUpdateCases(text);
      if (found.length === 1) {
        setAssistantUpdateDraft({ caseId: found[0].id });
        setAssistantMessages((current) => [...current, { role: "assistant", text: `Encontré ${found[0].client} (${found[0].id}). ¿Qué dato quieres cambiar? Puedo actualizar estado, responsable, tipo, contraparte, celular, correo, ciudad del cliente, ciudad del trámite, radicación o registrar un pago total.` }]);
      } else {
        setAssistantUpdateDraft({});
        setAssistantMessages((current) => [...current, { role: "assistant", text: found.length ? "Encontré varios expedientes. Elige el que quieres actualizar." : "Claro. ¿Qué expediente quieres actualizar? Escribe el nombre del cliente, la cédula o el número BV.", caseIds: found.map((item) => item.id), action: found.length ? "select-update" : undefined }]);
      }
    } else if (assistantUpdateDraft) {
      if (!assistantUpdateDraft.caseId) {
        const found = findAssistantUpdateCases(text);
        if (found.length === 1) {
          if (assistantUpdateDraft.paymentIntent) prepareAssistantFullPayment(found[0]);
          else {
            setAssistantUpdateDraft({ caseId: found[0].id });
            setAssistantMessages((current) => [...current, { role: "assistant", text: `Encontré ${found[0].client} (${found[0].id}). ¿Qué dato quieres cambiar? Puedo actualizar estado, responsable, tipo, contraparte, celular, correo, ciudad del cliente, ciudad del trámite, radicación o registrar un pago total.` }]);
          }
        } else {
          setAssistantMessages((current) => [...current, { role: "assistant", text: found.length ? "Hay varios expedientes con ese dato. Elige uno de la lista." : "No encontré ese expediente. Prueba con más partes del nombre, la cédula o el número BV.", caseIds: found.map((item) => item.id), action: found.length ? "select-update" : undefined }]);
        }
      } else if (fullPaymentRequest) {
        const item = caseRecords.find((record) => record.id === assistantUpdateDraft.caseId);
        if (item) prepareAssistantFullPayment(item);
      } else if (isClarificationRequest(text)) {
        setAssistantMessages((current) => [...current, { role: "assistant", text: "Dime qué dato del expediente quieres cambiar y su nuevo valor. Por ejemplo: «cambia el estado a Esperando respuesta» o «asígnaselo a Juan»." }]);
      } else {
        const parsed = parseCaseUpdate(text, statuses, processTypes, counterparties, activeUser, assistantUpdateDraft.field);
        if (parsed.field === "note") {
          beginAssistantEntry({ kind: "note", lookup: "", text: parsed.value ?? "", date: assistantData.today, time: "" }, assistantUpdateDraft.caseId);
          return;
        }
        const draft = { ...assistantUpdateDraft, ...parsed };
        if (!draft.field) {
          setAssistantMessages((current) => [...current, { role: "assistant", text: "¿Qué dato quieres cambiar? Puedo actualizar estado, responsable, tipo, contraparte, celular, correo, ciudad del cliente, ciudad del trámite, radicación o registrar un pago total." }]);
        } else if (!draft.value) {
          setAssistantUpdateDraft(draft);
          const prompts: Record<CaseUpdateField, string> = { clientCity: "¿En qué ciudad vive el cliente?", filingCity: "¿En qué ciudad se tramita el caso?", filings: "¿Cuál es el número de radicación?", status: `¿Cuál será el nuevo estado? Opciones: ${statuses.join(", ")}.`, owner: "¿El responsable será Juan o Luis?", phone: "¿Cuál es el nuevo celular?", email: "¿Cuál es el nuevo correo?", counterparty: `¿Quiénes son las contrapartes? Opciones: ${counterparties.join(", ")}.`, type: `¿Cuál es el nuevo tipo de proceso? Opciones: ${processTypes.join(", ")}.`, note: "¿Qué texto quieres agregar como nota?" };
          setAssistantMessages((current) => [...current, { role: "assistant", text: prompts[draft.field!] }]);
        } else {
          setAssistantUpdateDraft(draft);
          setAssistantMessages((current) => [...current, { role: "assistant", text: "Tengo el cambio preparado. Revisa el resumen y confirma si está correcto." }]);
        }
      }
    } else if (createRequest || assistantCaseDraft) {
      if (createRequest) setAssistantEntryDraft(null);
      const awaiting = assistantCaseDraft ? invalidOrMissingCaseFields(assistantCaseDraft)[0] : undefined;
      if (awaiting && isClarificationRequest(text)) {
        setAssistantMessages((current) => [...current, { role: "assistant", text: explanationForCaseDraft(assistantCaseDraft!, awaiting) }]);
        return;
      }
      if (assistantCaseDraft && /^(?:si|correcto|confirmar|crealo|crear|guardar|guardar caso|confirmar y crear)$/.test(normalized)) {
        if (invalidOrMissingCaseFields(assistantCaseDraft).length) assistantReply(caseIntakeMessage(assistantCaseDraft));
        else assistantReply("Pulsa «Confirmar y crear» para guardar los datos del borrador.");
        return;
      }
      const draft = readCaseIntake(text, assistantCaseDraft, { cases: caseRecords, processTypes, counterparties, statuses, owner: activeUser });
      setAssistantCaseDraft(draft);
      assistantReply(caseIntakeMessage(draft));
    } else if (!consultAssistant(text)) {
      assistantReply(assistantEntryDraft
        ? "Completa el borrador y usa el botón para guardarlo."
        : "Puedes consultar un expediente, pedir estadísticas, crear un caso o adjuntar un documento. Para crear un caso, envíame juntos los datos que tengas.");
    }
  };
  useEffect(() => {
    if (activeSection !== "casos" || caseView !== "Lista") return;
    const viewport = document.querySelector<HTMLDivElement>('[data-bv-platform] .bv-case-table-scroll');
    const table = viewport?.querySelector("table");
    const fixedViewport = fixedCaseScrollRef.current;
    if (!table || !viewport || !fixedViewport) return;
    const updateWidth = () => {
      const bounds = viewport.getBoundingClientRect();
      fixedViewport.style.left = `${bounds.left}px`;
      fixedViewport.style.width = `${bounds.width}px`;
      setCaseTableWidth(table.scrollWidth);
    };
    const syncFixed = () => { fixedViewport.scrollLeft = viewport.scrollLeft; };
    const syncTable = () => { viewport.scrollLeft = fixedViewport.scrollLeft; };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(table);
    observer.observe(viewport);
    window.addEventListener("resize", updateWidth);
    viewport.addEventListener("scroll", syncFixed);
    fixedViewport.addEventListener("scroll", syncTable);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateWidth);
      viewport.removeEventListener("scroll", syncFixed);
      fixedViewport.removeEventListener("scroll", syncTable);
    };
  }, [activeSection, caseView, visibleCases.length]);

  const calendarEvents = [
    ...caseRecords.flatMap((item) => [
      ...(item.dueDate ? [{ date: item.dueDate, title: `${item.deadlineLabel || "Vencimiento del proceso"} · ${item.client}`, caseId: item.id, kind: "Vencimiento", owners: item.owners }] : []),
      ...(item.alertDate ? [{ date: item.alertDate, title: `${item.alertMessage || item.alert}: ${item.client}`, caseId: item.id, kind: "Alerta", owners: item.owners }] : []),
      ...(item.annotations ?? []).filter((annotation) => annotation.reminderDate).map((annotation) => ({ date: annotation.reminderDate!, title: `Recordatorio · ${annotation.reference} · ${item.client}`, caseId: item.id, kind: "Recordatorio", owners: item.owners })),
    ]),
    ...tasks.filter((task) => task.dueDate).map((task) => ({ date: task.dueDate, title: `Tarea · ${task.title}`, caseId: task.caseId, kind: task.done ? "Tarea completada" : "Tarea", owners: [task.owner] })),
    ...alerts.map((alert) => ({ date: alert.date, title: `${alert.time ? `${alert.time} · ` : ""}${alert.title} · ${caseRecords.find((item) => item.id === alert.caseId)?.client ?? "Expediente"}`, caseId: alert.caseId, kind: alert.done ? "Alerta completada" : "Alerta", owners: [alert.owner] })),
  ];
  const calendarOffset = (new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay() + 6) % 7;
  const calendarCellCount = Math.ceil((calendarOffset + new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate()) / 7) * 7;
  const calendarDays = Array.from({ length: calendarCellCount }, (_, index) => {
    const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), index - calendarOffset + 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const paymentsByCase = (caseId: string) => payments.filter((payment) => payment.caseId === caseId).sort((a, b) => b.date.localeCompare(a.date));
  const activity = caseActivity({ cases: caseRecords, caseFields, caseColumnOrder, deletedCases, statuses, statusColors, tasks, alerts, processTypes, payments, documents, counterparties, documentCategories });
  const visibleActivity = activity.filter((entry) => `${entry.caseName} ${entry.action} ${entry.detail} ${entry.by}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) && (filter === "Todos" || (filter === "Hoy" && entry.timestamp && new Date(entry.timestamp).toLocaleDateString("sv-SE") === todayKey) || entry.by.startsWith(filter)));
  const visibleCalendarEvents = calendarEvents.filter((entry) => {
    const linkedCase = caseRecords.find((item) => item.id === entry.caseId);
    const matchesQuery = `${entry.title} ${entry.kind} ${linkedCase?.client ?? ""} ${linkedCase?.type ?? ""} ${counterpartyLabel(linkedCase?.counterparty)}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    return matchesQuery && (filter === "Todos" || (filter === "Hoy" && entry.date === todayKey) || entry.owners.some((owner) => owner.startsWith(filter)));
  });
  const undatedCases = scopedCases.filter((item) => !calendarEvents.some((entry) => entry.caseId === item.id));
  const pageKey = JSON.stringify([activeSection, caseView, stageTab, query, filter, caseStatusFilter, caseTypeFilter, annotationOrder, homeDrilldownScope]);
  const pageTotals: Partial<Record<SectionId, number>> = {
    inicio: displayHomeCases.length,
    casos: caseView === "Estadisticas" ? 0 : visibleCases.length,
    clientes: clients.length,
    documentos: documentCases.length,
    pagos: paymentCases.length,
    estadisticas: statistics.finance.length,
    tareas: visibleTasks.length,
    actividad: visibleActivity.length,
    calendario: filter === "Hoy" ? 0 : undatedCases.length,
  };
  const pageTotal = pageTotals[activeSection] ?? 0;
  const pageIndex = listPage.key === pageKey ? Math.min(listPage.index, Math.max(0, Math.ceil(pageTotal / pageSize) - 1)) : 0;
  const pageRows = <T,>(rows: T[]) => rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
  const casePage = pageRows(visibleCases);
  const filterOptions: Record<SectionId, string[]> = {
    inicio: ["Todos", "Juan", "Luis", "Hoy"], clientes: ["Todos", "Juan", "Luis", "Activo", "Sin cédula"], casos: ["Todos", "Juan", "Luis", "Sin cédula", "Sin contraparte"], tareas: ["Todos", "Juan", "Luis", "Hoy"], calendario: ["Todos", "Juan", "Luis", "Hoy"], documentos: ["Con documentos", "Todos", "Juan", "Luis", "Sin documentos"], pagos: ["Todos", "Con abonos", "Juan", "Luis", "Pendientes", "Pagados", "Sin honorarios"], estadisticas: ["Todos", "Juan", "Luis", "Hoy"], actividad: ["Todos", "Juan", "Luis", "Hoy"], configuracion: [],
  };

  const selectSection = (id: SectionId) => {
    window.scrollTo(0, 0);
    setActiveSection(id);
    setQuery("");
    setFilter(id === "documentos" ? "Con documentos" : "Todos");
    setCaseStatusFilter("");
    setCaseTypeFilter("");
    setHomeDrilldownScope(null);
    setSidebarOpen(false);
  };

  const leaveAssistant = () => {
    setAssistantOpen(false);
    setSidebarOpen(false);
  };

  const returnToMenu = () => {
    setAssistantOpen(false);
    window.requestAnimationFrame(() => assistantLauncher.current?.focus({ preventScroll: true }));
  };

  const selectAssistantCase = (item: CaseRecord, message: AssistantMessage) => {
    if (message.caseAction?.kind === "answer") {
      showAssistantCase(item, message.caseAction.topic, message.caseAction.question);
    } else if (message.caseAction?.kind === "entry") {
      if (assistantEntryDraft?.id === message.caseAction.draftId && !assistantEntryDraft.caseId) proposeAssistantEntry(assistantEntryDraft, [item]);
      else assistantReply("Puedes elegir el expediente desde el borrador actual.");
    } else if (message.action !== "select-update") {
      setAssistantCaseContext(item.id);
      openCaseTab(item.id, message.caseAction?.kind === "documents" ? "Documentos" : "Propiedades");
      leaveAssistant();
    } else if (assistantUpdateDraft?.paymentIntent) {
      prepareAssistantFullPayment(item);
    } else {
      setAssistantUpdateDraft({ caseId: item.id });
      setAssistantMessages((current) => [...current, { role: "assistant", text: `Elegiste ${item.client} (${item.id}). ¿Qué dato quieres cambiar? Puedo actualizar estado, responsable, tipo, contraparte, celular, correo, ciudad del cliente, ciudad del trámite, radicación o registrar un pago total.` }]);
    }
  };

  const openAssistantAgenda = () => {
    leaveAssistant();
    selectSection("inicio");
    setFilter("Inicio: vencimiento");
  };

  const changeLocalUser = (user: string) => {
    setLocalUser(user);
    setAssistantMessages([]);
    setAssistantQuery("");
    setAssistantCaseDraft(null);
    setAssistantUpdateDraft(null);
    setAssistantPaymentDraft(null);
    setAssistantEntryDraft(null);
    setAssistantCaseContext(null);
    setAssistantLookupTopic(null);
  };

  const openHomeMetric = (metricFilter: string) => {
    setStageTab("Todas");
    setHomeDrilldownScope(["Juan", "Luis", "Hoy"].includes(filter) ? filter : null);
    setActiveSection("casos");
    setCaseView("Lista");
    setFilter(metricFilter);
    setCaseStatusFilter("");
    setCaseTypeFilter("");
  };

  const saveTask = (draft: Pick<TaskRecord, "title" | "caseId" | "owner" | "priority" | "dueDate" | "dueTime">) => {
    if (!draft.title.trim() || !caseRecords.some((item) => item.id === draft.caseId)) return false;
    const now = new Date();
    const task: TaskRecord = { ...draft, id: `T-${window.crypto.randomUUID()}`, title: draft.title.trim(), done: false, createdAt: now.toLocaleString("es-CO"), createdAtIso: now.toISOString() };
    setTasks((current) => [task, ...current]);
    updateCase(task.caseId, {}, "Creó tarea", task.title, { taskCreateId: task.id });
    return true;
  };

  const createTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!saveTask(newTask)) return;
    setShowNewTask(false);
    setNewTask({ title: "", caseId: "", owner: activeUser, priority: "Media", dueDate: "", dueTime: "" });
  };

  const saveCalendarAlert = (draft: Pick<CalendarAlertRecord, "title" | "caseId" | "owner" | "date" | "time" | "url">) => {
    const item = caseRecords.find((record) => record.id === draft.caseId);
    const title = draft.title.trim();
    if (!item || !title || !draft.date) return false;
    const now = new Date();
    const alert: CalendarAlertRecord = { ...draft, id: `A-${window.crypto.randomUUID()}`, title, owner: draft.owner || item.owners[0] || activeUser, createdAt: now.toLocaleString("es-CO"), createdAtIso: now.toISOString() };
    setAlerts((current) => [alert, ...current]);
    updateCase(item.id, {}, "Creó alerta de calendario", `${alert.date} · ${title} · ${alert.owner}`);
    return true;
  };

  const createCalendarAlert = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!saveCalendarAlert({ ...calendarAlertDraft, date: calendarSelectedDate, url: calendarAlertDraft.url.trim() })) return;
    setCalendarAlertDraft({ caseId: "", title: "", owner: "", time: "", url: "" });
    setShowCalendarAlert(false);
  };

  const applyAlertAsTask = (item: CaseRecord) => {
    const title = item.alertMessage?.trim() || item.deadlineLabel?.trim() || (item.alert !== "Sin alerta" ? item.alert : "") || `Revisar alerta de ${item.client}`;
    const dueDate = item.dueDate || item.alertDate || "";
    const priority: TaskRecord["priority"] = ["Vence hoy", "Atención prioritaria"].includes(item.alert) ? "Alta" : "Media";
    const linkedTask = tasks.find((task) => task.id === item.alertTaskId && task.caseId === item.id);
    if (linkedTask) {
      setTasks((current) => current.map((task) => task.id === linkedTask.id ? { ...task, title, dueDate, dueTime: item.dueTime || "", priority } : task));
      updateCase(item.id, {}, "Actualizó tarea de alerta", `${title}${dueDate ? ` · ${dueDate}` : ""}`);
      return;
    }
    const task: TaskRecord = { id: `T-${window.crypto.randomUUID()}`, title, caseId: item.id, owner: item.owners[0] || activeUser, priority, dueDate, dueTime: item.dueTime || "", done: false, createdAt: new Date().toLocaleString("es-CO"), createdAtIso: new Date().toISOString() };
    setTasks((current) => [task, ...current]);
    updateCase(item.id, { alertTaskId: task.id }, "Aplicó alerta como tarea", `${title}${dueDate ? ` · ${dueDate}` : ""}`, { taskCreateId: task.id });
  };

  const updateCase = (id: string, patch: Partial<CaseRecord>, action?: string, detail?: string, linkedUndo?: NonNullable<CaseHistoryEntry["undo"]>) => {
    if (patch.counterparty !== undefined) patch = { ...patch, counterparty: caseCounterparties(patch.counterparty), counterpartySourceDate: "", counterpartySourceReference: "" };
    setCaseRecords((current) => current.map((item) => {
      if (item.id !== id) return item;
      const previous = Object.fromEntries(Object.keys(patch).map((key) => [key, item[key as keyof CaseRecord]])) as Partial<Omit<CaseRecord, "id" | "history">>;
      const undo = Object.keys(previous).length || linkedUndo ? { values: previous, ...linkedUndo } : undefined;
      const history = action ? [{ at: new Date().toLocaleString("es-CO"), timestamp: Date.now(), by: activeUser, action, detail: detail ?? "", undo }, ...item.history] : item.history;
      return { ...item, ...patch, history };
    }));
  };

  const changeClientPriority = (caseId: string) => {
    const group = clientGroups.get(caseId);
    if (!group) return;
    if (group.priority) {
      for (const item of group.cases) {
        if (item.priority) updateCase(item.id, { priority: false }, "Quitó prioridad del cliente", item.client);
      }
    } else {
      updateCase(group.primary.id, { priority: true }, "Marcó cliente como importante", group.primary.client);
    }
    setListPage({ key: pageKey, index: 0 });
  };

  const updateCustomValue = (caseId: string, field: CustomCaseField, value: string) => {
    const item = caseRecords.find((record) => record.id === caseId);
    if (!item || (item.customValues?.[field.id] ?? "") === value) return;
    if (field.type === "select" && value && !field.options.includes(value)) return;
    updateCase(caseId, { customValues: { ...item.customValues, [field.id]: value } }, `Actualizó ${field.name}`, `${item.customValues?.[field.id] || "Sin definir"} → ${value || "Sin definir"}`);
  };

  const updateTableCaseField = (caseId: string, field: "type" | "owners", value: string) => {
    const item = caseRecords.find((record) => record.id === caseId);
    if (!item) return;
    if (field === "owners") {
      const owners = value === "Ambos" ? ["Juan Valencia", "Luis Hernando Barrios"] : value ? [value] : [];
      if (item.owners.join("|") !== owners.join("|")) updateCase(caseId, { owners }, "Actualizó responsable", `${item.owners.join(", ") || "Sin responsable"} → ${owners.join(", ") || "Sin responsable"}`);
      return;
    }
    if (item[field] === value) return;
    updateCase(caseId, { type: value }, "Actualizó tipo", `${item.type || "Sin definir"} → ${value}`);
  };

  const registerCounterparty = (value: string) => {
    const names = caseCounterparties(value).map((name) => counterparties.find((party) => counterpartyKey(party) === counterpartyKey(name)) ?? name);
    if (names.length) setCounterparties((current) => caseCounterparties([...current, ...names]));
    return names;
  };

  const updateCounterparties = (item: CaseRecord, names: string[], context = "") => {
    const before = counterpartyLabel(item.counterparty);
    const after = counterpartyLabel(names);
    if (before !== after) updateCase(item.id, { counterparty: names }, "Actualizó contrapartes", [context, [before || "Por confirmar", after || "Por confirmar"].join(" → ")].filter(Boolean).join("\n"));
  };

  const openCaseTab = (caseId: string, tab: CaseDetailTab, focusDeadline = false) => {
    setSelectedCaseId(caseId);
    setCaseTab(tab);
    setDeadlineEditorCase(focusDeadline ? caseId : null);
  };

  const closeCase = () => {
    setDeadlineEditorCase(null);
    setSelectedCaseId(null);
  };

  const selectCaseTab = (tab: CaseDetailTab) => {
    setDeadlineEditorCase(null);
    setCaseTab(tab);
  };

  const moveCaseToStage = (item: CaseRecord, next: string) => {
    const stage = registerStages.find((entry) => entry.stored === next);
    if (!stage || primaryCaseStage(item) === stage.id) return;
    const primary = clientGroups.get(item.id)?.primary ?? item;
    updateCase(item.id, { customValues: { ...item.customValues, local_tipo: stage.stored }, stageTabs: [...new Set([...(item.stageTabs ?? []), stage.id])] }, "Cambió etapa del expediente", stage.id);
    if (activeSection === "casos" && stageTab === primaryCaseStage(primary) && (primary.id === item.id || !["Cerrado", "Costas cobradas"].includes(item.status))) {
      setStageTab(stage.id);
      setListPage({ key: "", index: 0 });
    }
  };

  const deleteCustomField = (id: string) => {
    const field = caseFields.find((item) => item.id === id);
    if (!field) return;
    const at = new Date().toLocaleString("es-CO");
    const timestamp = Date.now();
    setCaseFields((current) => current.filter((item) => item.id !== id));
    setCaseColumnOrder((current) => current.filter((item) => item !== id));
    setCaseRecords((current) => current.map((item) => {
      if (!item.customValues || !(id in item.customValues)) return item;
      const customValues = { ...item.customValues };
      const previous = customValues[id];
      delete customValues[id];
      return { ...item, customValues, history: previous ? [{ at, timestamp, by: activeUser, action: `Eliminó columna ${field.name}`, detail: `Valor anterior: ${previous}` }, ...item.history] : item.history };
    }));
  };

  const confirmAssistantUpdate = () => {
    const draft = assistantUpdateDraft;
    const item = caseRecords.find((record) => record.id === draft?.caseId);
    if (!draft?.field || !draft.value || !item) return;
    const origin = "Origen: Asistente guiado";
    const field = draft.field;
    const value = draft.value;
    if (field === "status") {
      if (item.status === value) {
        setAssistantMessages((current) => [...current, { role: "assistant", text: "Ese expediente ya tiene ese estado. No hice cambios." }]);
        setAssistantUpdateDraft(null);
        return;
      }
      requestStatusChange(item.id, value, origin);
    } else if (field === "filings") {
      const existing = item.filings ?? (item.customValues?.local_radicado ? filingNumbers(item.customValues.local_radicado) : []);
      const extra = filingNumbers(value).filter((entry) => !existing.some((prior) => prior.number === entry.number));
      if (extra.length) updateCase(item.id, { filings: [...existing, ...extra] }, "Agregó radicación", origin + "\n" + extra.map((entry) => entry.number).join(" · "));
      else {
        setAssistantMessages((current) => [...current, { role: "assistant", text: "La radicación ya figura en este expediente." }]);
        setAssistantUpdateDraft(null);
        return;
      }
    } else if (field === "counterparty") {
      updateCounterparties(item, value.split(" · "), origin);
    } else if (field === "note") {
      beginAssistantEntry({ kind: "note", lookup: "", text: value, date: assistantData.today, time: "" }, item.id);
      return;
    } else {
      const oldValue = field === "owner" ? item.owners.join(", ") : item[field] ?? "";
      const nextValue = field === "type" ? registerProcessType(value) : field === "email" ? normalizeClientEmail(value) : value;
      if (nextValue === null) {
        setAssistantUpdateDraft({ caseId: item.id, field });
        setAssistantMessages((current) => [...current, { role: "assistant", text: "Escribe una dirección de correo completa y válida." }]);
        return;
      }
      if (oldValue === nextValue) {
        setAssistantMessages((current) => [...current, { role: "assistant", text: "Ese expediente ya tiene ese valor. No hice cambios." }]);
        setAssistantUpdateDraft(null);
        return;
      }
      const patch: Partial<CaseRecord> = field === "owner" ? { owners: [nextValue] } : { [field]: nextValue };
      updateCase(item.id, patch, `Actualizó ${assistantUpdateLabels[field].toLocaleLowerCase()}`, `${origin}\n${oldValue || "Vacío"} → ${nextValue}`);
    }
    setAssistantUpdateDraft(null);
    setAssistantMessages((current) => [...current, { role: "assistant", text: `Actualicé ${item.client} (${item.id}) y registré el cambio en el historial.`, caseIds: [item.id] }]);
  };

  const deleteCase = (caseId: string, reason: DeletedCaseRecord["reason"] = "manual") => {
    const current: PlatformSnapshot = { cases: caseRecords, caseFields, caseColumnOrder, deletedCases, statuses, statusColors, tasks, alerts, processTypes, payments, documents, counterparties, documentCategories };
    const next = archiveDeletedCase(current, caseId, activeUser, new Date(), reason);
    if (next === current) return;
    setCaseRecords(next.cases);
    setTasks(next.tasks);
    setAlerts(next.alerts);
    setPayments(next.payments);
    setDocuments(next.documents);
    setDeletedCases(next.deletedCases);
    setDeleteCaseId(null);
    setSelectedCaseId(null);
  };

  const undoActivity = (caseId: string, timestamp: number | undefined) => {
    if (!timestamp) return;
    const item = caseRecords.find((record) => record.id === caseId);
    const entry = item?.history.find((record) => record.timestamp === timestamp);
    if (!item || !entry?.undo) return;
    if (entry.undo.deleteCase) {
      deleteCase(caseId, "undo_creation");
      return;
    }
    const { values } = entry.undo;
    const undonePayment = entry.undo.paymentId ? payments.find((payment) => payment.id === entry.undo?.paymentId) : null;
    if (entry.undo.paymentId) setPayments((current) => current.filter((payment) => payment.id !== entry.undo?.paymentId));
    if (entry.undo.documentId) setDocuments((current) => current.filter((document) => document.id !== entry.undo?.documentId));
    if (entry.undo.taskCreateId) setTasks((current) => current.filter((task) => task.id !== entry.undo?.taskCreateId));
    if (entry.undo.taskState) {
      const taskState = entry.undo.taskState;
      setTasks((current) => current.map((task) => task.id === taskState.id ? { ...task, done: taskState.done, completedBy: taskState.completedBy } : task));
    }
    setCaseRecords((current) => current.map((record) => record.id !== caseId ? record : {
      ...record, ...values, ...(undonePayment ? { paid: String(Math.max(0, amountValue(record.paid) - undonePayment.amount)) } : {}),
      history: [{ at: new Date().toLocaleString("es-CO"), timestamp: Date.now(), by: activeUser, action: "Deshizo un cambio", detail: entry.action }, ...record.history.map((historyEntry) => historyEntry.timestamp === timestamp ? { ...historyEntry, undo: undefined } : historyEntry)],
    }));
  };

  const savePayment = (item: CaseRecord, amount: number, date: string, note: string) => {
    const payment: PaymentRecord = { id: `P-${window.crypto.randomUUID()}`, caseId: item.id, amount, date, note, by: activeUser };
    setPayments((current) => [payment, ...current]);
    updateCase(item.id, { paid: String(amountValue(item.paid) + amount) }, "Registró pago", `${formatCOP(amount)} · ${date}${payment.note ? ` · ${payment.note}` : ""}`, { paymentId: payment.id });
  };

  const recordPayment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = Number(paymentForm.amount);
    const item = caseRecords.find((record) => record.id === paymentForm.caseId);
    if (!item || !paymentForm.date || !Number.isFinite(amount) || amount <= 0) return;
    savePayment(item, amount, paymentForm.date, paymentForm.note.trim());
    setPaymentOpen(false);
    setPaymentForm({ caseId: "", amount: "", date: localDateKey(new Date()), note: "" });
  };

  const confirmAssistantPayment = () => {
    if (!assistantPaymentDraft?.date || !assistantPaymentCase || !assistantPaymentBalance) return;
    const item = assistantPaymentCase;
    const amount = assistantPaymentBalance;
    savePayment(item, amount, assistantPaymentDraft.date, "Pago total registrado desde el asistente BV");
    setAssistantPaymentDraft(null);
    setAssistantMessages((current) => [...current, { role: "assistant", text: `Registré ${formatCOP(amount)} para completar los honorarios de ${item.client}. El saldo quedó en cero.`, caseIds: [item.id] }]);
  };

  const addDocument = (caseId: string, draft: Pick<DocumentRecord, "name" | "category" | "url">) => {
    const document: DocumentRecord = { ...draft, id: "D-" + window.crypto.randomUUID(), caseId, addedAt: todayKey, by: activeUser };
    setDocuments((current) => [document, ...current]);
    updateCase(caseId, {}, "Agregó documento", document.name + " · " + document.category, { documentId: document.id });
  };

  const uploadDocument = async (caseId: string, file: File, category: string) => {
    if (!onDriveUpload) throw new Error("Inicia sesión para subir archivos.");
    const commit = await onDriveUpload(caseId, file, category);
    setDocuments((current) => addDriveDocument(current, commit.document));
    setCaseRecords((current) => current.map((item) => addDriveDocumentToCase(item, commit)));
    return commit;
  };

  const toggleTask = (task: TaskRecord, done: boolean) => {
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, done, completedBy: done ? activeUser : undefined } : item));
    updateCase(task.caseId, {}, done ? "Completó tarea" : "Reabrió tarea", task.title, { taskState: { id: task.id, done: task.done, completedBy: task.completedBy } });
  };

  const requestStatusChange = (caseId: string, next: string, origin = "") => {
    const current = caseRecords.find((item) => item.id === caseId);
    if (!current || current.status === next) return;
    updateCase(caseId, { status: next, statusSourceDate: "" }, "Cambió estado", `${origin ? `${origin}\n` : ""}${current.status} → ${next}`);
  };

  const registerProcessType = (value: string) => {
    const type = resolveCaseType(value, processTypes);
    if (type) setProcessTypes((current) => {
      const existing = resolveCaseType(type, current);
      return current.includes(existing) ? current : [...current, existing].sort((a, b) => a.localeCompare(b, "es"));
    });
    return type;
  };

  const saveCase = (data: typeof newCase, origin: "Formulario" | "Asistente guiado", createdAt: Date, customValues: Record<string, string> = {}, subject = "") => {
    const nationalId = normalizeClientNationalId(data.nationalId);
    const email = normalizeClientEmail(data.email);
    if (!nationalId || email === null || !data.client.trim() || !data.phone.trim()) {
      const message = !nationalId ? "Escribe una cédula de 5 a 11 dígitos." : email === null ? "Escribe una dirección de correo completa y válida." : "Completa el nombre y el celular del cliente.";
      if (origin === "Formulario") setCaseFormError(message);
      else setAssistantMessages((current) => [...current, { role: "assistant", text: message }]);
      return null;
    }
    const type = registerProcessType(data.type) || unspecifiedCaseType;
    const clientCity = normalizeCaseCity(data.clientCity);
    const filingCity = normalizeCaseCity(data.filingCity);
    if (data.clientCity.trim() && !clientCity || data.filingCity.trim() && !filingCity) {
      const message = "Escribe una sola ciudad para el cliente y una sola ciudad para el trámite.";
      if (origin === "Formulario") setCaseFormError(message);
      else setAssistantMessages((current) => [...current, { role: "assistant", text: message }]);
      return null;
    }
    const stage = registerStages.find((entry) => entry.stored === data.stage) ?? registerStages[0];
    const filings = filingNumbers(data.filingNumber);
    if (data.filingNumber.trim() && !filings.length) filings.push({ number: data.filingNumber.trim(), kind: "Referencia abreviada" });
    const timestamp = createdAt.getTime();
    const occupiedIds = new Set(caseRecords.map((record) => record.id));
    const seed = window.crypto.getRandomValues(new Uint32Array(1))[0] % 90000000 + 10000000;
    let sequence = seed;
    while (occupiedIds.has(`BV-${sequence}`)) sequence = sequence === 99999999 ? 10000000 : sequence + 1;
    const id = `BV-${sequence}`;
    const item: CaseRecord = { id, client: data.client.trim().toLocaleUpperCase(), nationalId, clientCity, filingCity, filings, stageTabs: [stage.id], customValues: { ...customValues, local_tipo: stage.stored }, phone: data.phone.trim(), email, relativeName: data.relativeName.trim(), relativePhone: data.relativePhone.trim(), relativeRelationship: data.relativeRelationship, counterparty: caseCounterparties(data.counterparty), type, caseSubject: subject.trim() || undefined, owners: [data.owner], status: data.status, alert: "Sin alerta", alertDate: "", dueDate: "", fees: "", paid: "", notes: [], annotations: [], driveUrl: "", history: [{ at: createdAt.toLocaleString("es-CO"), timestamp, by: activeUser, action: "Caso creado", detail: `Origen: ${origin}\nEstado inicial: ${data.status}`, undo: { deleteCase: true } }] };
    setCaseRecords((current) => [item, ...current]);
    setCounterparties((current) => caseCounterparties([...current, ...caseCounterparties(item.counterparty)]));
    setShowNewCase(false);
    setActiveSection("casos");
    setCaseView("Lista");
    setStageTab("Todas");
    setFilter("Todos");
    setCaseStatusFilter("");
    setCaseTypeFilter("");
    setHomeDrilldownScope(null);
    setQuery("");
    if (origin === "Formulario") openCaseTab(id, "Propiedades");
    setNewCase({ client: "", clientCity: "", filingCity: "", filingNumber: "", stage: "Expediente", nationalId: "", phone: "", email: "", relativeName: "", relativePhone: "", relativeRelationship: "", counterparty: [] as string[], type: initialProcessTypes[0], status: "Prospecto", owner: "Juan Valencia" });
    setNewCaseCustomValues({});
    setNewCaseSubject("");
    setCaseFormError("");
    return item;
  };

  const createCase = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    saveCase(newCase, "Formulario", new Date(), newCaseCustomValues, newCaseSubject);
  };

  const confirmAssistantCase = () => {
    const draft = assistantCaseDraft;
    if (!draft || invalidOrMissingCaseFields(draft).length || assistantIntakeDuplicate) return;
    if (draft.status && draft.status !== "Prospecto" && !statuses.includes(draft.status)) {
      assistantReply(`«${draft.status}» no figura en el catálogo. Selecciona el estado inicial del expediente.`);
      return;
    }
    const created = saveCase({
      client: draft.client!, clientCity: draft.clientCity ?? "", filingCity: draft.filingCity ?? "", filingNumber: draft.filingNumber ?? "",
      stage: draft.stage ?? "Expediente", nationalId: draft.nationalId!, phone: draft.phone!.replace(/[()\s.-]/g, ""),
      email: draft.email ?? "", relativeName: draft.relativeName ?? "", relativePhone: draft.relativePhone ?? "", relativeRelationship: draft.relativeRelationship ?? "",
      counterparty: intakeCounterparties(draft.counterparty!), type: draft.type!, status: draft.status ?? "Prospecto", owner: draft.owner ?? activeUser,
    }, "Asistente guiado", new Date(), {}, draft.subject);
    if (!created) return;
    setAssistantCaseDraft(null);
    setAssistantCaseContext(created.id);
    setAssistantLookupTopic(null);
    assistantReply(`Creé el expediente de ${created.client} · ${created.id}.${onDriveUpload ? " Puedes adjuntar sus documentos ahora." : ""}`, { caseIds: [created.id] });
  };

  const addCaseNote = (caseId: string, draft: Omit<CaseAnnotation, "by">) => {
    const item = caseRecords.find((record) => record.id === caseId);
    if (!item) return false;
    const note = draft.text;
    const annotation: CaseAnnotation = { ...draft, by: activeUser };
    const noteLine = `${annotation.date} · ${annotation.reference}: ${annotation.text}${annotation.reminderDate ? ` · Recordarme ${annotation.reminderDate}` : ""}`;
    const assignment = item.status !== "Cerrado" ? juanAssignment(note) : "";
    const existing = tasks.some((task) => task.caseId === caseId && task.owner === juanOwner && !task.done && normalizeAssistantText(task.title) === normalizeAssistantText(assignment));
    const assignedTask: TaskRecord | undefined = assignment && !existing ? {
      id: "T-" + window.crypto.randomUUID(), title: assignment, caseId, owner: juanOwner,
      priority: "Media", done: false, dueDate: assignmentDeadline(assignment), createdAt: annotation.date,
      source: "annotation", sourceNoteDate: annotation.date, sourceNoteReference: annotation.reference,
    } : undefined;
    if (assignedTask) setTasks((current) => [assignedTask, ...current]);
    updateCase(caseId, { notes: [noteLine, ...item.notes], annotations: [annotation, ...(item.annotations ?? [])] }, "Agregó una anotación",
      assignedTask ? noteLine + "\nTarea asignada a Juan Pablo Valencia" : noteLine, assignedTask ? { taskCreateId: assignedTask.id } : undefined);
    return true;
  };

  const saveAssistantEntry = (values: AssistantEntryValues) => {
    if (!assistantEntryDraft || !assistantEntryCase || assistantEntryDraft.kind === "document") return false;
    const { kind } = assistantEntryDraft;
    const { id: caseId, client } = assistantEntryCase;
    const { text, date, time, owner, priority, reference, reminderDate } = values;
    const saved = kind === "note" ? addCaseNote(caseId, { text, date, reference, reminderDate: reminderDate || undefined })
      : kind === "task" ? saveTask({ title: text, caseId, owner, priority, dueDate: date, dueTime: time })
        : saveCalendarAlert({ title: text, caseId, owner, date, time });
    if (!saved) return false;
    const when = kind === "note" ? reminderDate : date;
    assistantReply(`Guardé ${kind === "reminder" ? "el" : "la"} ${entryLabels[kind]} en ${client} · ${caseId}.${when ? ` ${kind === "task" ? "Fecha límite" : "Recordatorio"} · ${assistantDateLabel(when)}${time ? " a las " + time : ""}.` : ""}`, { caseIds: [caseId] });
    setAssistantEntryDraft(null);
    return true;
  };

  const downloadLocalBackup = () => {
    const data = storageReady
      ? JSON.stringify({ cases: caseRecords, caseFields, caseColumnOrder, deletedCases, statuses, statusColors, tasks, alerts, processTypes, payments, documents, counterparties, documentCategories }, null, 2)
      : window.localStorage.getItem("bv-platform-cases-v1") ?? "{}";
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `barrios-valencia-respaldo-${localDateKey(new Date())}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div data-bv-platform className={cn("min-h-screen min-w-0 bg-white text-slate-800", assistantOpen ? "[--bv-sidebar-width:360px]" : sidebarCollapsed ? "[--bv-sidebar-width:56px]" : "[--bv-sidebar-width:192px]")}>
      {storageError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950"><span>{storageError}</span><button type="button" onClick={downloadLocalBackup} className="border border-amber-500 px-2 py-1 font-medium">Descargar copia</button></div>}
      {paymentOpen && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/35 p-3" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentOpen(false); }}>
        <form role="dialog" aria-modal="true" aria-label="Registrar pago" onSubmit={recordPayment} onKeyDown={(event) => { if (event.key === "Escape") setPaymentOpen(false); }} className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          <header className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-[#10263c]">Registrar pago</h2>
          </header>
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <label className={cn(caseLabel, "sm:col-span-2")}>Expediente
              <select required value={paymentForm.caseId} onChange={(event) => setPaymentForm({ ...paymentForm, caseId: event.target.value })} className={caseField}>
                <option value="">Seleccionar caso</option>
                {caseRecords.map((item) => <option key={item.id} value={item.id}>{item.client} · {item.type}</option>)}
              </select>
            </label>
            <label className={caseLabel}>Valor recibido
              <input autoFocus required min="1" type="number" value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} className={caseField} />
            </label>
            <label className={caseLabel}>Fecha del pago
              <input required type="date" value={paymentForm.date} onChange={(event) => setPaymentForm({ ...paymentForm, date: event.target.value })} className={caseField} />
            </label>
            <label className={cn(caseLabel, "sm:col-span-2")}>Nota
              <input value={paymentForm.note} onChange={(event) => setPaymentForm({ ...paymentForm, note: event.target.value })} className={caseField} placeholder="Referencia o medio de pago" />
            </label>
          </div>
          <div className="border-t border-slate-200 px-4 py-3">
            <CaseFormActions onCancel={() => setPaymentOpen(false)} submitLabel="Guardar pago" />
          </div>
        </form>
      </div>}
      <header className="sticky top-0 z-40 flex h-12 items-center justify-between border-b border-slate-200 bg-white px-3 lg:hidden">
        <span className="text-sm font-semibold text-slate-900">Barrios Valencia</span>
        <button type="button" onClick={() => sidebarOpen ? leaveAssistant() : setSidebarOpen(true)} aria-label={sidebarOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={sidebarOpen} aria-controls="bv-workspace-sidebar" className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-700 hover:bg-slate-50">
          <Icon name={sidebarOpen ? "close" : "menu"} className="h-[18px] w-[18px]" />
        </button>
      </header>

      {sidebarOpen && <button type="button" aria-label="Cerrar barra lateral" className="fixed inset-0 top-12 z-30 bg-slate-950/25 lg:hidden" onClick={leaveAssistant} />}

      <aside id="bv-workspace-sidebar" aria-label="Barra lateral de la plataforma" className={cn("fixed inset-y-0 left-0 top-12 z-40 flex min-h-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 motion-reduce:transition-none lg:top-0 lg:w-[var(--bv-sidebar-width)]",
        !sidebarOpen && "hidden lg:flex", assistantOpen ? "w-[min(100vw,420px)]" : "w-52 px-2 py-3")}>
        {assistantOpen ? <SidebarAssistant
          user={activeUser}
          query={assistantQuery}
          messages={assistantMessages}
          cases={caseRecords}
          onQueryChange={setAssistantQuery}
          onSubmit={sendAssistantMessage}
          onCaseSelect={selectAssistantCase}
          onOpenAgenda={openAssistantAgenda}
          onBack={returnToMenu}
          onAttach={onDriveUpload ? () => {
            if (assistantCaseDraft) assistantReply("Confirma la creación del expediente para adjuntar sus documentos.");
            else assistantEntryShortcut("document");
          } : undefined}
          caseActions={assistantCurrentCase && !assistantEntryDraft && !assistantCaseDraft && !assistantPaymentDraft && !assistantUpdateDraft ? {
            name: assistantCurrentCase.client,
            onSelect: assistantEntryShortcut,
          } : undefined}
          shortcuts={[
            { label: "Cuántos casos", onSelect: () => consultAssistant("¿Cuántos casos tenemos?") },
            { label: "Estadísticas", onSelect: () => consultAssistant("Estadísticas generales") },
            { label: "Consultar caso", onSelect: () => { setAssistantLookupTopic("progress"); assistantReply("Escribe el nombre, el apellido, la cédula o el número BV."); } },
            { label: "Agregar anotación", onSelect: () => assistantEntryShortcut("note") },
            { label: "Crear tarea", onSelect: () => assistantEntryShortcut("task") },
            { label: "Crear recordatorio", onSelect: () => assistantEntryShortcut("reminder") },
            { label: "Crear caso", onSelect: () => {
              setAssistantCaseDraft({ owner: activeUser });
              assistantReply("Envíame juntos los datos que tengas del cliente y del caso. Puedes pegar varias líneas con nombre, cédula, celular, tipo de proceso y contrapartes. Revisaré qué falta antes de crear el expediente.");
            } },
            ...(onDriveUpload ? [{ label: "Subir documento", onSelect: () => assistantEntryShortcut("document") }] : []),
            { label: "Actualizar caso", onSelect: () => { setAssistantUpdateDraft({}); setAssistantMessages([{ role: "assistant", text: "¿Qué expediente quieres actualizar? Escribe el nombre del cliente, la cédula o el número BV." }]); } },
            { label: "Revisar plazos", onSelect: () => consultAssistant("Plazos y alertas") },
            { label: "Registrar pago total", onSelect: () => setAssistantQuery("Registrar pago total") },
          ]}
        >
          {assistantEntryDraft && assistantEntryCase && (assistantEntryDraft.kind === "document" ? onDriveUpload && <section aria-label="Adjuntar documentos al expediente" className="mt-4 border-t border-slate-200 pt-3">
            <h3 className="text-sm font-semibold text-[#10263c]">Adjuntar a Drive</h3>
            <p className="mb-3 mt-1 break-words text-xs text-slate-600">{assistantEntryCase.client} · {assistantEntryCase.id}</p>
            <CaseDriveUpload key={assistantEntryDraft.id} categories={documentCategories}
              onUpload={(file, category) => uploadDocument(assistantEntryCase.id, file, category)}
              onCancel={() => setAssistantEntryDraft(null)}
              onComplete={(count) => {
                setAssistantEntryDraft((previous) => previous?.id === assistantEntryDraft.id ? null : previous);
                assistantReply(`${count === 1 ? "Guardé un archivo" : `Guardé ${count} archivos`} en el Drive de ${assistantEntryCase.client} · ${assistantEntryCase.id}. Puedes verlos en Documentos.`, { caseIds: [assistantEntryCase.id], caseAction: { kind: "documents" } });
              }}
            />
          </section> : <AssistantEntryForm
            key={assistantEntryDraft.id}
            draft={{ ...assistantEntryDraft, kind: assistantEntryDraft.kind }}
            item={assistantEntryCase}
            today={assistantData.today}
            user={activeUser}
            onSave={saveAssistantEntry}
            onCancel={() => { setAssistantEntryDraft(null); assistantReply("Borrador descartado."); }}
          />)}
          {assistantCaseDraft && <AssistantCaseForm
            draft={assistantCaseDraft}
            statuses={statuses}
            processTypes={processTypes}
            counterparties={counterparties}
            user={activeUser}
            duplicate={assistantIntakeDuplicate}
            onChange={(patch) => setAssistantCaseDraft((previous) => previous ? patchCaseIntake(previous, patch) : previous)}
            onCancel={() => { setAssistantCaseDraft(null); assistantReply("Borrador descartado."); }}
            onCreate={confirmAssistantCase}
            onOpenDuplicate={(item) => showAssistantCase(item, "progress", "")}
          />}
          {assistantUpdateDraft && assistantUpdateCase && <section aria-label="Actualizar expediente" className="mt-4 border-t border-slate-200 pt-3">
            <h3 className="text-sm font-semibold text-[#10263c]">Actualizar expediente</h3>
            <p className="mt-1 break-words text-xs text-slate-600">{assistantUpdateCase.client} · {assistantUpdateCase.id}</p>
            {assistantUpdateDraft.field && assistantUpdateDraft.value && <CaseFacts className="mt-3 grid-cols-1" items={[
              { label: "Dato", value: assistantUpdateLabels[assistantUpdateDraft.field] },
              { label: "Actual", value: assistantUpdateDraft.field === "owner" ? assistantUpdateCase.owners.map(displayPlatformPerson).join(", ") : assistantUpdateDraft.field === "note" ? "Se agregará una nota" : assistantUpdateDraft.field === "filings" ? assistantUpdateCase.filings?.map((entry) => entry.number).join(" · ") || "Sin radicación" : String(assistantUpdateCase[assistantUpdateDraft.field] ?? "") || "Vacío" },
              { label: "Nuevo", value: assistantUpdateDraft.value },
            ]} />}
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => { setAssistantUpdateDraft(null); setAssistantMessages((current) => [...current, { role: "assistant", text: "Cancelé el cambio. El expediente no se modificó." }]); }} className={caseSecondaryButton}>Cancelar</button>
              {assistantUpdateDraft.field && assistantUpdateDraft.value && <button type="button" onClick={confirmAssistantUpdate} className={casePrimaryButton}>Confirmar cambio</button>}
            </div>
          </section>}
          {assistantPaymentDraft && assistantPaymentCase && <section aria-label="Confirmar pago total" className="mt-4 border-t border-slate-200 pt-3">
            <h3 className="text-sm font-semibold text-[#10263c]">Confirmar pago total</h3>
            <p className="mt-1 break-words text-xs text-slate-600">{assistantPaymentCase.client} · {assistantPaymentCase.id}</p>
            <CaseFacts className="mt-3" items={[
              { label: "Honorarios", value: formatCOP(amountValue(assistantPaymentCase.fees)) },
              { label: "Ya pagado", value: formatCOP(amountValue(assistantPaymentCase.paid)) },
              { label: "Pago a registrar", value: formatCOP(assistantPaymentBalance) },
            ]} />
            <label className={cn(caseLabel, "mt-3")}>Fecha del pago
              <input type="date" value={assistantPaymentDraft.date} onChange={(event) => setAssistantPaymentDraft({ ...assistantPaymentDraft, date: event.target.value })} className={caseField} />
            </label>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setAssistantPaymentDraft(null)} className={caseSecondaryButton}>Cancelar</button>
              <button type="button" disabled={!assistantPaymentDraft.date || !assistantPaymentBalance} onClick={confirmAssistantPayment} className={casePrimaryButton}>Registrar pago</button>
            </div>
          </section>}
        </SidebarAssistant> : <>
          <div className={cn("flex h-10 shrink-0 items-center gap-2 px-1", sidebarCollapsed && "lg:justify-center lg:px-0")}>
            <Image src="/barriosvalencia.png" alt="" width={36} height={36} className={cn("h-8 w-8 shrink-0 object-contain", sidebarCollapsed && "lg:hidden")} priority />
            <div className={cn("min-w-0", sidebarCollapsed && "lg:hidden")}>
              <Link href="/" className="block truncate text-[13px] font-semibold text-slate-900">Barrios Valencia</Link>
              <p className="text-[11px] text-slate-500">Gestión jurídica</p>
            </div>
            <button type="button" onClick={() => setSidebarCollapsed((value) => !value)} aria-label={sidebarCollapsed ? "Expandir barra lateral" : "Contraer barra lateral"} className={cn("ml-auto hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 lg:flex", sidebarCollapsed && "lg:ml-0")}>
              <Icon name="chevron" className={cn("h-4 w-4 transition", !sidebarCollapsed && "rotate-180")} />
            </button>
          </div>

          <p className={cn("mb-1 mt-6 shrink-0 px-2 text-[10px] font-semibold uppercase text-slate-500", sidebarCollapsed && "lg:hidden")}>Espacio de trabajo</p>
          <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-y-contain" aria-label="Navegación de plataforma">
            {menuItems.map((item) => (
              <button key={item.id} type="button" onClick={() => selectSection(item.id)} aria-current={activeSection === item.id ? "page" : undefined} title={sidebarCollapsed ? item.label : undefined} className={cn("flex h-8 w-full items-center gap-2 border-l-2 px-2 text-left text-[12px] transition", sidebarCollapsed && "lg:justify-center lg:px-0", activeSection === item.id ? "border-[#A1805E] bg-[#f4f1ed] font-medium text-[#10263C]" : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900")}>
                <Icon name={item.id} className="h-[17px] w-[17px] shrink-0" />
                <span className={cn(sidebarCollapsed && "lg:sr-only")}>{item.label}</span>
              </button>
            ))}
          </nav>

          <footer className="mt-2 shrink-0 border-t border-slate-200 pt-2">
            <button ref={assistantLauncher} type="button" onClick={() => setAssistantOpen(true)} aria-label={`Abrir asistente de ${sessionName}`} title={`Asistente · ${sessionName}`} className={cn("flex min-h-12 w-full items-center gap-2 rounded-lg bg-[#f1f6fb] px-1.5 py-1.5 text-left hover:bg-[#e6f0fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16467a]", sidebarCollapsed && "lg:justify-center lg:px-0")}>
              <SessionAvatar user={activeUser} />
              <span className={cn("min-w-0 flex-1", sidebarCollapsed && "lg:hidden")}>
                <span className="block text-xs font-semibold text-[#10263c]">Asistente</span>
                <span className="block truncate text-[10px] text-slate-600">{sessionName}</span>
              </span>
              <Icon name="chevron" className={cn("h-3.5 w-3.5 shrink-0 text-[#315875]", sidebarCollapsed && "lg:hidden")} />
            </button>
            {onSignOut && <button type="button" onClick={onSignOut} aria-label="Cerrar sesión" className="mt-1 min-h-8 w-full px-1 text-center text-[11px] text-slate-600 hover:text-slate-900">{sidebarCollapsed ? "Salir" : "Cerrar sesión"}</button>}
          </footer>
        </>}
      </aside>

      <div className="min-w-0 transition-[margin] duration-200 motion-reduce:transition-none lg:ml-[var(--bv-sidebar-width)]">
        <header className={cn("border-b px-4 py-3 sm:px-6", activeSection === "inicio" ? "border-blue-100 bg-[#f4f8fd]" : "border-slate-200 bg-white")}>
          <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase text-slate-500">{active.eyebrow}</p>
              <h1 className="mt-0.5 text-xl font-semibold leading-7 text-slate-900">{active.title}</h1>
            </div>
            <div className="flex items-center gap-2">
              {!signedInUser && <select aria-label="Usuario activo" value={localUser} onChange={(event) => changeLocalUser(event.target.value)} className="hidden border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 sm:block">
                <option value={juanOwner}>{displayPlatformPerson(juanOwner)}</option><option>Luis Hernando Barrios</option>
              </select>}
              {activeSection === "casos" && <button onClick={() => { setCaseFormError(""); setShowNewCase(true); }} className="shrink-0 bg-[#10263C] px-3 py-2 text-xs font-medium text-white hover:bg-[#25445f]">+ Nuevo caso</button>}
              {activeSection === "tareas" && <button onClick={() => { setNewTask((current) => ({ ...current, owner: activeUser })); setShowNewTask(true); }} className="shrink-0 bg-[#10263C] px-3 py-2 text-xs font-medium text-white hover:bg-[#25445f]">+ Nueva tarea</button>}
              {activeSection === "pagos" && <button onClick={() => { setPaymentForm((current) => ({ ...current, caseId: caseRecords[0]?.id ?? "" })); setPaymentOpen(true); }} className="shrink-0 bg-[#10263C] px-3 py-2 text-xs font-medium text-white hover:bg-[#25445f]">+ Registrar pago</button>}
            </div>
          </div>
        </header>

        <main className="mx-auto min-w-0 max-w-[1500px] px-3 pt-3 pb-9 sm:px-5">
          <p className="mb-2 max-w-3xl text-xs leading-5 text-slate-500">{active.description}</p>
          {activeSection === "inicio" && (
            <section aria-label="Indicadores de inicio" className="mb-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4">
              {homeMetrics.map((metric) => (
                <button key={metric.filter} type="button" onClick={() => openHomeMetric(metric.filter)} className={cn("flex min-w-0 flex-col gap-1 border-t-2 px-3 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#16467a] sm:px-4", metric.color)}>
                  <span className="flex w-full items-start justify-between gap-2 text-[11px] font-medium leading-4">
                    {metric.label}<span aria-hidden="true" className="shrink-0 opacity-70">↗</span>
                  </span>
                  <span className="mt-auto text-xl font-semibold leading-7 tabular-nums">{metric.count}</span>
                </button>
              ))}
            </section>
          )}

          {activeSection === "estadisticas" && (
            <section className="mb-3 grid grid-cols-2 border-y border-slate-200 sm:grid-cols-4">
              {[["Casos visibles", String(statisticsCases.length)], ["Casos activos", String(statistics.open)], ["Honorarios acordados", showPaymentBalance(statisticsCases.some((item) => outstandingFeeBalance(item.fees, item.paid) !== null) ? statistics.fees : null)], ["Recaudado", formatCOP(statistics.paid)]].map(([label, value], index) => <div key={label} className={cn("py-2", index > 0 && "border-l border-slate-200 pl-3")}><p className="text-[10px] text-slate-500">{label}</p><p className="mt-0.5 text-base font-semibold text-slate-900">{value}</p></div>)}
            </section>
          )}
          {activeSection === "estadisticas" && filter === "Hoy" && <p className="mb-2 text-[10px] text-slate-500">Hoy muestra expedientes con movimiento, pago o fecha programada hoy. Los importes son sus totales acumulados.</p>}

          {activeSection === "pagos" && <section className="mb-3 grid grid-cols-2 border-y border-slate-200 sm:grid-cols-4">{[["Expedientes", String(paymentCases.length)], ["Honorarios acordados", showPaymentBalance(paymentBalances.length ? paymentCases.reduce((sum, item) => sum + amountValue(item.fees), 0) : null)], ["Cobrado", formatCOP(paymentCases.reduce((sum, item) => sum + amountValue(item.paid), 0))], ["Saldo con honorarios definidos", showPaymentBalance(paymentBalances.length ? paymentBalances.reduce((sum, balance) => sum + balance, 0) : null)]].map(([label, value], index) => <div key={label} className={cn("py-2", index > 0 && "border-l border-slate-200 pl-3")}><p className="text-[10px] text-slate-500">{label}</p><p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{value}</p></div>)}</section>}

          {activeSection === "casos" && <section className="border-b border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-200 pb-2">
              <nav aria-label="Vistas de casos" className="flex max-w-full flex-wrap items-center gap-1 rounded-xl bg-[#f1f5f9] p-1">{["Lista", "Tablero", "Prospectos", "Cerrados", "Estadisticas", "Pagados"].map((view) => <button key={view} type="button" aria-pressed={caseView === view} onClick={() => setCaseView(view)} className={cn("min-h-8 rounded-lg px-2.5 py-1 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16467a]", caseView === view ? "bg-[#16467a] text-white" : "text-slate-600 hover:bg-white hover:text-[#16467a]")}>{view === "Estadisticas" ? "Estadísticas" : view}</button>)}</nav>
              <button type="button" onClick={() => setAddStatusOpen((value) => !value)} className="px-2 py-2 text-[11px] text-slate-500 hover:text-slate-900">+ Crear estado</button>
            <nav aria-label="Etapas de expedientes" className="ml-auto flex min-w-0 max-w-full gap-1.5 overflow-x-auto px-0.5 py-1">
              {[{ id: "Todas", color: "#334155", tint: "#e2e8f0" }, ...registerStages].map((tab) => <button key={tab.id} type="button" onClick={() => { setStageTab(tab.id); setHomeDrilldownScope(null); if (filter.startsWith("Inicio:")) setFilter("Todos"); }} aria-pressed={stageTab === tab.id} style={{ backgroundColor: stageTab === tab.id ? tab.color : tab.tint, color: stageTab === tab.id ? "white" : tab.color, borderBottomColor: tab.color }} className="min-h-8 shrink-0 rounded-full border border-b-2 border-transparent px-3 py-1.5 text-[11px] font-semibold hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#16467a] sm:text-xs">{tab.id}</button>)}
            </nav>
            </div>
            {addStatusOpen && <div className="border-b border-slate-200 py-2"><form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); const name = statusDraft.trim(); if (name && !statuses.includes(name)) { setStatuses((current) => [...current, name]); setStatusColors((current) => ({ ...current, [name]: statusDraftColor })); } setStatusDraft(""); }}><input autoFocus value={statusDraft} onChange={(event) => setStatusDraft(event.target.value)} placeholder="Nombre del nuevo estado" className="h-8 min-w-0 w-full border border-slate-300 px-2 text-xs outline-none focus:border-[#A1805E] sm:w-56"/><label title="Color del estado" className="flex h-8 items-center gap-1 border border-slate-300 px-1.5 text-[11px] text-slate-500"><input type="color" value={statusDraftColor} onChange={(event) => setStatusDraftColor(event.target.value)} aria-label="Elegir color del estado" className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"/>Color</label><button className="h-8 bg-[#10263C] px-3 text-xs text-white">Agregar estado</button></form><div className="mt-2 flex flex-wrap gap-2">{statuses.map((status) => <label key={status} className="flex items-center gap-1 border border-slate-200 px-1.5 py-1 text-[10px] text-slate-600"><input type="color" value={statusColors[status] ?? "#e2e8f0"} onChange={(event) => setStatusColors((current) => ({ ...current, [status]: event.target.value }))} aria-label={`Color de ${status}`} className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"/>{status}</label>)}</div></div>}
          </section>}

          <section className="min-w-0 border-t border-slate-200">
            {activeSection !== "configuracion" && <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 py-2">
              <div className="flex flex-wrap items-center gap-1">
                {filterOptions[activeSection].map((item) => (
                  <button key={item} type="button" onClick={() => { setFilter(item); setHomeDrilldownScope(null); if (activeSection === "casos" && item === "Todos") { setCaseStatusFilter(""); setCaseTypeFilter(""); } if (activeSection === "calendario" && item === "Hoy") { setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setCalendarSelectedDate(todayKey); } }} aria-pressed={filter === item} className={cn("px-2.5 py-1.5 text-[11px]", activeSection === "inicio"
                    ? "rounded-md text-slate-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 aria-pressed:bg-blue-100 aria-pressed:font-semibold aria-pressed:text-blue-900"
                    : filter === item ? "bg-[#e9edf1] font-medium text-[#10263C]" : "text-slate-500 hover:bg-slate-100")}>{item === "Juan" ? "Juan Pablo" : item}</button>
                ))}
                {activeSection === "casos" && homeDrilldownScope && <button type="button" onClick={() => setHomeDrilldownScope(null)} className="border border-slate-300 px-2 py-1 text-[10px] text-slate-600">{homeDrilldownScope} ×</button>}
              </div>
              <div className="flex min-w-0 w-full flex-wrap items-center gap-2 sm:w-auto">
                {activeSection === "casos" && caseView !== "Estadisticas" && <label className="flex items-center gap-1.5 text-[11px] text-slate-500">Novedad<select aria-label="Ordenar por fecha de la última novedad" value={annotationOrder} onChange={(event) => setAnnotationOrder(event.target.value === "oldest" ? "oldest" : "recent")} className="h-8 border border-slate-300 bg-white px-2 text-[11px] text-[#10263C]"><option value="recent">Más reciente</option><option value="oldest">Más antigua</option></select></label>}
                {activeSection === "casos" && caseView !== "Estadisticas" && <label className="flex items-center gap-1.5 text-[11px] text-slate-500">Tipo<select aria-label="Filtrar casos por tipo" value={caseTypeFilter} onChange={(event) => setCaseTypeFilter(event.target.value)} className="h-8 max-w-52 border border-slate-300 bg-white px-2 text-[11px] text-[#10263C]"><option value="">Todos los tipos</option>{availableCaseTypes.map((type) => <option key={type}>{type}</option>)}</select></label>}
                {activeSection === "casos" && <label className="flex items-center gap-1.5 text-[11px] text-slate-500">Estado<select value={caseStatusFilter} onChange={(event) => setCaseStatusFilter(event.target.value)} aria-label="Filtrar casos por estado" className="h-8 max-w-44 border border-slate-300 bg-white px-2 text-[11px] text-[#10263C] outline-none focus:border-[#315875]"><option value="">Todos los estados</option>{availableCaseStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>}
                <span className="text-[11px] text-slate-400">{activeSection === "casos" ? visibleCases.length : activeSection === "estadisticas" ? statisticsCases.length : activeSection === "inicio" ? displayHomeCases.length : activeSection === "tareas" ? visibleTasks.length : activeSection === "clientes" ? clients.length : activeSection === "documentos" ? documentCases.length : activeSection === "pagos" ? paymentCases.length : activeSection === "actividad" ? visibleActivity.length : activeSection === "calendario" ? visibleCalendarEvents.length : 0} registros</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={`Buscar en ${active.title}`} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-[#38689b] focus:ring-2 focus:ring-[#dbeafe] sm:w-56 sm:flex-none" placeholder={activeSection === "casos" ? "Buscar expedientes…" : "Buscar…"} />
              </div>
            </div>}

            {activeSection === "casos" && caseView === "Estadisticas" && <div className="grid gap-x-8 gap-y-5 border-b border-slate-200 py-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <section>
                <h2 className="mb-2 text-sm font-semibold text-slate-900">Casos por tipo</h2>
                <div className="grid gap-x-5 sm:grid-cols-2">
                  {visibleCaseTypes.map(({ name, count }) => <button key={name} type="button" onClick={() => { setCaseTypeFilter(name === "Sin tipo" ? unspecifiedCaseType : name); setCaseView("Lista"); }} className="flex justify-between gap-4 border-b border-slate-100 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 hover:underline"><span>{name}</span><span className="font-semibold tabular-nums text-slate-900">{count}</span></button>)}
                </div>
                {!visibleCaseTypes.length && <p className="py-4 text-xs text-slate-400">No hay casos para estos filtros.</p>}
              </section>
              <section>
                <h2 className="mb-2 text-sm font-semibold text-slate-900">Casos por etapa</h2>
                <div className="divide-y divide-slate-100">{[...caseStages].sort((a, b) => b[1] - a[1]).map(([stage, count]) => <div key={stage} className="flex justify-between gap-4 py-2 text-xs text-slate-700"><span>{stage}</span><span className="font-semibold tabular-nums text-slate-900">{count}</span></div>)}</div>
              </section>
            </div>}

            {activeSection === "calendario" ? (
              <div className="py-3">
                <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><button aria-label="Mes anterior" onClick={() => { const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1); setCalendarMonth(month); setCalendarSelectedDate(localDateKey(month)); setFilter("Todos"); }} className="h-8 w-8 border border-slate-200">‹</button><button aria-label="Mes siguiente" onClick={() => { const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1); setCalendarMonth(month); setCalendarSelectedDate(localDateKey(month)); setFilter("Todos"); }} className="h-8 w-8 border border-slate-200">›</button><h2 className="ml-1 text-sm font-semibold capitalize">{calendarMonth.toLocaleDateString("es-CO", { month: "long", year: "numeric" })}</h2></div><button onClick={() => { const now = new Date(); setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setCalendarSelectedDate(todayKey); setFilter("Hoy"); }} className="border border-slate-200 px-3 py-1.5 text-xs">Hoy</button></div>
                <div className="grid grid-cols-7 border-l border-t border-slate-200">{["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((day) => <div key={day} className="border-b border-r border-slate-200 bg-[#f2f4f6] py-2 text-center text-[10px] text-slate-500">{day}</div>)}{calendarDays.map((date) => { const events = visibleCalendarEvents.filter((entry) => entry.date === date); const inMonth = date.slice(0, 7) === `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, "0")}`; return <button key={date} onClick={() => { setCalendarSelectedDate(date); if (date !== todayKey) setFilter("Todos"); }} className={cn("min-h-14 border-b border-r border-slate-200 p-1 text-left hover:bg-slate-50 sm:min-h-16", !inMonth && "bg-slate-50 text-slate-300", calendarSelectedDate === date && "bg-[#edf2f5]")}><span className="text-[10px]">{Number(date.slice(-2))}</span><span className="mt-1 hidden space-y-0.5 sm:block">{events.slice(0, 2).map((entry, index) => <span key={`${entry.caseId}-${index}`} className="block truncate border-l-2 border-[#A1805E] pl-1 text-[9px] text-slate-600">{entry.title}</span>)}{events.length > 2 && <span className="text-[9px] text-slate-400">+{events.length - 2} más</span>}</span>{events.length > 0 && <i className="mt-1 block h-1 w-1 rounded-full bg-[#A1805E] sm:hidden" />}</button>; })}</div>
                <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-b border-slate-200 pb-2"><button type="button" disabled={!caseRecords.length} onClick={() => { setNewTask({ title: "", caseId: "", owner: activeUser, priority: "Media", dueDate: calendarSelectedDate, dueTime: "" }); setShowNewTask(true); }} className="border border-slate-300 px-3 py-1.5 text-xs text-[#10263C] disabled:opacity-40">+ Tarea para este día</button><button type="button" disabled={!caseRecords.length} onClick={() => { setCalendarAlertDraft({ caseId: "", title: "", owner: activeUser, time: "", url: "" }); setShowCalendarAlert((open) => !open); }} className="bg-[#10263C] px-3 py-1.5 text-xs text-white disabled:opacity-40">+ Alerta para este día</button></div>
                {showCalendarAlert && <form onSubmit={createCalendarAlert} className="grid gap-2 border-b border-slate-200 bg-slate-50 px-3 py-3 sm:grid-cols-2"><p className="text-xs font-semibold text-slate-800 sm:col-span-2">Nueva alerta · {calendarSelectedDate}</p><label className="text-[11px] text-slate-600 sm:col-span-2">Asunto<input autoFocus required value={calendarAlertDraft.title} onChange={(event) => setCalendarAlertDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Ej. Revisar respuesta de Colpensiones" className="mt-1 h-8 w-full border border-slate-300 bg-white px-2 text-xs" /></label><label className="text-[11px] text-slate-600">Expediente<select required value={calendarAlertDraft.caseId} onChange={(event) => setCalendarAlertDraft((current) => ({ ...current, caseId: event.target.value }))} className="mt-1 h-8 w-full border border-slate-300 bg-white px-2 text-xs"><option value="">Elegir expediente...</option>{caseRecords.map((item) => <option key={item.id} value={item.id}>{item.client} · {item.type}</option>)}</select></label><label className="text-[11px] text-slate-600">Responsable<select value={calendarAlertDraft.owner} onChange={(event) => setCalendarAlertDraft((current) => ({ ...current, owner: event.target.value }))} className="mt-1 h-8 w-full border border-slate-300 bg-white px-2 text-xs"><option value={juanOwner}>{displayPlatformPerson(juanOwner)}</option><option>Luis Hernando Barrios</option></select></label><label className="text-[11px] text-slate-600 sm:col-span-2">Hora (opcional)<input type="time" value={calendarAlertDraft.time} onChange={(event) => setCalendarAlertDraft((current) => ({ ...current, time: event.target.value }))} className="mt-1 h-8 w-full border border-slate-300 bg-white px-2 text-xs" /></label><label className="text-[11px] text-slate-600 sm:col-span-2">Enlace de audiencia o reunión (opcional)<input type="url" pattern="https://.*" title="Usa un enlace que empiece por https://" value={calendarAlertDraft.url} onChange={(event) => setCalendarAlertDraft((current) => ({ ...current, url: event.target.value }))} placeholder="https://..." className="mt-1 h-8 w-full min-w-0 border border-slate-300 bg-white px-2 text-xs" /></label><div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setShowCalendarAlert(false)} className="px-3 py-1.5 text-xs text-slate-600">Cancelar</button><button className="bg-[#10263C] px-3 py-1.5 text-xs text-white">Guardar alerta</button></div></form>}
                <div className="mt-2 border-t border-slate-200"><h3 className="py-2 text-xs font-semibold">Agenda · {new Date(`${calendarSelectedDate}T00:00:00`).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })}</h3>{visibleCalendarEvents.filter((entry) => entry.date === calendarSelectedDate).map((entry, index) => <button key={`${entry.caseId}-${index}`} onClick={() => { setSelectedCaseId(entry.caseId); setCaseTab(entry.kind === "Tarea" ? "Tareas" : "Propiedades"); }} className="flex w-full justify-between border-t border-slate-100 py-2 text-left text-xs hover:bg-slate-50"><span>{entry.title}</span><span className="text-[10px] text-slate-500">{entry.kind}</span></button>)}{!visibleCalendarEvents.some((entry) => entry.date === calendarSelectedDate) && <p className="py-4 text-xs text-slate-400">No hay eventos para esta fecha.</p>}</div>
                {filter !== "Hoy" && undatedCases.length > 0 && <div className="mt-2 border-t border-slate-200 pt-2"><h3 className="text-xs font-semibold text-slate-800">Expedientes sin fechas programadas <span className="font-normal text-slate-500">({undatedCases.length})</span></h3><div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{pageRows(undatedCases).map((item) => <button key={item.id} type="button" onClick={() => { setSelectedCaseId(item.id); setCaseTab("Propiedades"); }} className="text-left text-[11px] text-[#315875] hover:underline">{item.client}</button>)}</div></div>}
              </div>
            ) : activeSection === "pagos" ? (
              <div className="overflow-x-auto"><table className="bv-payment-table w-full min-w-[850px] text-left"><thead className="border-b border-slate-200 bg-[#f2f4f6] text-[10px] uppercase text-slate-500"><tr>{["Cliente / caso", "Honorarios", "Pagado", "Saldo", "Último pago", ""].map((heading) => <th key={heading} className="px-2 py-2 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{pageRows(paymentCases).map((item) => { const latest = latestPaymentDates.get(item.id); const paid = amountValue(item.paid); const fees = amountValue(item.fees); return <tr key={item.id}><td className="px-2 py-2"><button onClick={() => { setSelectedCaseId(item.id); setCaseTab("Pagos"); }} className="text-left text-xs font-medium hover:underline">{item.client}</button><span className="block text-[10px] text-slate-500">{item.type} · {item.id}</span></td><td className="px-2 py-2 text-xs">{fees ? formatCOP(fees) : <input aria-label={`Honorarios de ${item.client}`} defaultValue={item.fees} onBlur={(event) => updateCase(item.id, { fees: event.currentTarget.value }, "Actualizó honorarios", event.currentTarget.value)} placeholder="Definir honorarios" className="h-7 w-32 border border-slate-200 px-1" />}</td><td className="px-2 py-2 text-xs">{formatCOP(paid)}</td><td className="px-2 py-2 text-xs">{showPaymentBalance(outstandingFeeBalance(item.fees, item.paid))}</td><td className="px-2 py-2 text-xs">{latest ? latest.split("-").reverse().join("/") : "Sin pagos"}</td><td className="px-2 py-2"><button onClick={() => { setPaymentForm({ caseId: item.id, amount: "", date: localDateKey(new Date()), note: "" }); setPaymentOpen(true); }} className="border border-slate-300 px-2 py-1 text-[10px]">Registrar abono</button></td></tr>; })}{paymentCases.length === 0 && <tr><td colSpan={6} className="px-2 py-4 text-center text-xs text-slate-500">No hay casos para estos filtros.</td></tr>}</tbody></table></div>
            ) : activeSection === "actividad" ? (
              <div className="divide-y divide-slate-200">{pageRows(visibleActivity).map((entry) => <article key={entry.historyKey} className="flex justify-between gap-3 py-3"><div className="min-w-0"><p className="text-[10px] text-slate-500">{entry.at} · {entry.by}</p><p className="mt-1 text-xs font-semibold">{entry.action} · {entry.archived ? <span className="text-slate-500">{entry.caseName} (eliminado)</span> : <button onClick={() => { setSelectedCaseId(entry.caseId); setCaseTab("Historial"); }} className="text-[#315875] hover:underline">{entry.caseName}</button>}</p><p className="mt-0.5 whitespace-pre-line text-xs text-slate-600">{entry.detail}</p></div>{!entry.archived && entry.undo && (entry.action !== "Registró pago" || entry.undo.paymentId) && (entry.action !== "Creó tarea" || entry.undo.taskCreateId) && (entry.action !== "Completó tarea" && entry.action !== "Reabrió tarea" || entry.undo.taskState) && <button onClick={() => undoActivity(entry.caseId, entry.timestamp)} className="h-7 shrink-0 border border-slate-300 px-2 text-[10px]">Deshacer</button>}</article>)}{visibleActivity.length === 0 && <p className="py-4 text-xs text-slate-500">No hay movimientos para estos filtros.</p>}</div>
            ) : activeSection === "tareas" ? (
              <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead className="border-b border-slate-200 bg-[#f2f4f6] text-[10px] uppercase text-slate-500"><tr>{["", "Tarea", "Caso vinculado", "Responsable", "Prioridad", "Fecha límite", "Estado"].map((heading) => <th key={heading} className="px-2.5 py-2 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{pageRows(visibleTasks).map((task) => { const linkedCase = caseRecords.find((item) => item.id === task.caseId); return <tr key={task.id} className={cn("hover:bg-slate-50", task.done && "text-slate-400")}><td className="w-8 px-2.5 py-2"><input type="checkbox" checked={task.done} aria-label={task.done ? "Marcar tarea pendiente" : "Completar tarea"} onChange={(event) => toggleTask(task, event.target.checked)} /></td><td className={cn("max-w-64 truncate px-2.5 py-2 text-xs font-medium", task.done ? "line-through" : "text-slate-900")}>{task.title}{task.sourceNoteDate && <span className="mt-0.5 block text-[10px] text-slate-500">Encargo anotado el {displayDate(task.sourceNoteDate)}</span>}</td><td className="px-2.5 py-2"><button onClick={() => { if (linkedCase) { setSelectedCaseId(linkedCase.id); setCaseTab("Propiedades"); } }} className="max-w-52 truncate text-left text-xs text-[#315875] hover:underline">{linkedCase?.client ?? "Caso eliminado"}</button></td><td className="px-2.5 py-2 text-xs text-slate-600">{displayPlatformPerson(task.owner)}</td><td className="px-2.5 py-2 text-xs text-slate-600">{task.priority}</td><td className="px-2.5 py-2 text-xs text-slate-600">{task.dueDate || "Sin fecha"}{task.dueTime ? " " + task.dueTime : ""}</td><td className="px-2.5 py-2 text-xs text-slate-500">{task.done ? `Completada${task.completedBy ? ` por ${task.completedBy}` : ""}` : "Pendiente"}</td></tr>; })}{visibleTasks.length === 0 && <tr><td colSpan={7} className="px-3 py-4 text-center text-xs text-slate-500">{tasks.length ? "No hay tareas para estos filtros." : "Todavía no hay tareas."} <button onClick={() => setShowNewTask(true)} className="ml-1 font-medium text-[#315875] hover:underline">Crear tarea</button></td></tr>}</tbody></table></div>
            ) : activeSection === "inicio" ? (
              <div>
                <h2 className="bg-[#10263C] px-3 py-2 text-sm font-semibold text-white">Pendientes por expediente</h2>
                <div className="divide-y divide-slate-100">{pageRows(displayHomeCases).map((item) => {
                  const reasons = followUps.get(item.id) ?? [];
                  return <article key={item.id} className="grid gap-2 px-3 py-3 even:bg-[#f7faff] hover:bg-blue-50 focus-within:bg-blue-50 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                    <div className="min-w-0"><button type="button" onClick={() => { setSelectedCaseId(item.id); setCaseTab("Propiedades"); }} className="text-left text-xs font-semibold text-[#10263C] hover:text-blue-800 hover:underline">{item.client}</button><p className="mt-0.5 text-[11px] text-slate-500">{item.id} · {item.type}</p></div>
                    <ul className="space-y-1">{reasons.map((reason, index) => <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                      <button type="button" onClick={() => { setSelectedCaseId(item.id); setCaseTab(reason.kind === "tarea" ? "Tareas" : "Propiedades"); }} className="text-left text-slate-700 hover:underline">{reason.kind === "tarea" ? "Tarea · " : ""}{reason.label}</button>
                      {reason.date ? <time dateTime={reason.date} className={cn("whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums", reason.date < todayKey ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-950")}>{reason.date < todayKey ? "Vencido · " : ""}{displayDate(reason.date)}{reason.time ? " · " + reason.time : ""}</time> : <span className="text-[11px] text-slate-500">Sin fecha límite</span>}
                    </li>)}</ul>
                  </article>;
                })}{!displayHomeCases.length && <p className="py-4 text-xs text-slate-500">No hay pendientes para estos filtros.</p>}</div>
              </div>
            ) : activeSection === "estadisticas" ? (
              <div className="grid gap-x-5 lg:grid-cols-2">
                <DistributionPie title="Casos por tipo" totalLabel={`${statisticsCases.length} expedientes`} entries={statistics.typeFinance.map((item) => ({ label: item.name, value: item.count }))} />
                <DistributionPie title="Recaudo por tipo" totalLabel="Participación del cobrado" entries={statistics.typeFinance.map((item) => ({ label: item.name, value: item.paid }))} formatValue={formatCOP} />
                <DistributionPie title="Recaudo por grupo de contrapartes" totalLabel="Participación del cobrado" entries={statistics.counterpartyFinance.map((item) => ({ label: item.name, value: item.paid }))} formatValue={formatCOP} />
                <section className="border-b border-slate-200 py-3 lg:col-span-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold text-slate-900">Recaudo por tipo de caso</h2><span className="text-[10px] text-slate-500">Ordenado por dinero cobrado</span></div>
                  <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[11px]"><thead className="border-b border-slate-200 bg-[#f2f4f6] text-[10px] uppercase text-slate-500"><tr>{["Tipo de caso", "Casos", "Honorarios", "Cobrado", "Saldo", "Promedio cobrado", "Abonos"].map((heading) => <th key={heading} className="px-2 py-2 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{statistics.typeFinance.map((item, index) => <tr key={item.name}><td className="px-2 py-2 font-medium text-slate-800">{index === 0 && item.paid > 0 && <span className="mr-1 text-[#A1805E]">●</span>}{item.name}</td><td className="px-2 py-2 tabular-nums">{item.count}</td><td className="px-2 py-2 tabular-nums">{showPaymentBalance(item.balance === null ? null : item.fees)}</td><td className="px-2 py-2 font-semibold tabular-nums text-[#10263C]">{formatCOP(item.paid)}</td><td className="px-2 py-2 tabular-nums">{showPaymentBalance(item.balance)}</td><td className="px-2 py-2 tabular-nums">{formatCOP(item.averagePaid)}</td><td className="px-2 py-2 tabular-nums">{item.paymentCount}</td></tr>)}{!statistics.typeFinance.length && <tr><td colSpan={7} className="px-2 py-4 text-slate-500">No hay casos para estos filtros.</td></tr>}</tbody></table></div>
                  <p className="mt-2 text-[10px] text-slate-500">Cobrado refleja el total pagado de cada expediente; para medir ganancia neta faltaría registrar costos.</p>
                </section>
                <section className="border-b border-slate-200 py-3 lg:border-r lg:pr-5"><div className="flex items-baseline justify-between"><h2 className="text-sm font-semibold text-slate-900">Casos por estado</h2><span className="text-[11px] text-slate-400">{statisticsCases.length} expedientes</span></div><div className="mt-2 flex flex-wrap items-center gap-3"><div className="relative h-28 w-28 shrink-0" role="img" aria-label="Gráfico circular de casos por estado" style={{ background: statisticsCases.length ? `conic-gradient(${statistics.gradient})` : "#e2e8f0", borderRadius: "50%" }}><div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-[#f8f9fa]"><span className="text-2xl font-semibold text-slate-900">{statisticsCases.length}</span><span className="text-[10px] text-slate-500">casos</span></div></div><div className="min-w-[180px] flex-1 space-y-2">{statistics.statusCounts.map((item) => <div key={item.status} className="flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2 text-slate-600"><i className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: item.color }} /> <span className="truncate">{item.status}</span></span><span className="font-medium text-slate-800">{item.count}</span></div>)}{!statistics.statusCounts.length && <p className="text-xs text-slate-400">No hay casos para estos filtros.</p>}</div></div></section>
                <section className="border-b border-slate-200 py-3 lg:pl-1"><h2 className="text-sm font-semibold text-slate-900">Casos activos por responsable</h2><div className="mt-2 space-y-2">{statistics.owners.map((item, index) => <div key={item.owner}><div className="mb-1.5 flex justify-between text-xs"><span className="text-slate-600">{item.owner}</span><span className="font-semibold text-slate-900">{item.count}</span></div><div className="h-2 w-full bg-slate-100"><div className="h-full" style={{ width: `${statistics.open ? Math.max(3, (item.count / statistics.open) * 100) : 0}%`, backgroundColor: index === 0 ? "#315875" : "#A1805E" }} /></div></div>)}</div><p className="mt-2 text-[10px] text-slate-400">Un expediente con dos responsables cuenta para ambos.</p></section>
                <section className="border-b border-slate-200 py-3 lg:col-span-2"><h2 className="text-sm font-semibold text-slate-900">Recaudo por grupo de contrapartes</h2><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[600px] text-left text-[11px]"><thead className="border-b border-slate-200 bg-[#f2f4f6] text-[10px] uppercase text-slate-500"><tr>{["Contraparte", "Casos", "Honorarios", "Cobrado", "Saldo"].map((heading) => <th key={heading} className="px-2 py-2 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{statistics.counterpartyFinance.map((item) => <tr key={item.name}><td className="px-2 py-2 text-slate-800">{item.name}</td><td className="px-2 py-2 tabular-nums">{item.count}</td><td className="px-2 py-2 tabular-nums">{showPaymentBalance(item.balance === null ? null : item.fees)}</td><td className="px-2 py-2 font-medium tabular-nums">{formatCOP(item.paid)}</td><td className="px-2 py-2 tabular-nums">{showPaymentBalance(item.balance)}</td></tr>)}{!statistics.counterpartyFinance.length && <tr><td colSpan={5} className="px-2 py-4 text-slate-500">No hay casos para estos filtros.</td></tr>}</tbody></table></div></section>
                <section className="border-b border-slate-200 py-3 lg:col-span-2"><h2 className="text-sm font-semibold text-slate-900">Honorarios y pagos por caso</h2><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-[11px]"><thead className="border-b border-slate-200 bg-[#f2f4f6] text-[10px] uppercase text-slate-500"><tr>{["Cliente", "Tipo", "Honorarios", "Cobrado", "Saldo"].map((heading) => <th key={heading} className="px-2 py-2 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{pageRows(statistics.finance).map((item) => <tr key={item.id}><td className="px-2 py-2 text-slate-800">{item.name}</td><td className="px-2 py-2 text-slate-600">{item.type}</td><td className="px-2 py-2 tabular-nums">{showPaymentBalance(item.balance === null ? null : item.fees)}</td><td className="px-2 py-2 font-medium tabular-nums">{formatCOP(item.paid)}</td><td className="px-2 py-2 tabular-nums">{showPaymentBalance(item.balance)}</td></tr>)}{!statistics.finance.length && <tr><td colSpan={5} className="px-2 py-4 text-slate-500">Registra honorarios o pagos para ver estos importes.</td></tr>}</tbody></table></div></section>
              </div>
            ) : activeSection === "casos" ? (
              caseView === "Estadisticas" ? <div className="grid gap-x-10 sm:grid-cols-2">{statuses.filter((status) => visibleCases.some((item) => item.status === status)).map((status) => { const count = visibleCases.filter((item) => item.status === status).length; return <div key={status} className="flex items-center gap-3 border-b border-slate-100 py-2"><span className="w-48 truncate text-xs text-slate-600">{status}</span><span className="h-2" style={{ backgroundColor: statusColors[status], width: `${Math.max(6, count * 25)}px` }} /><span className="text-xs text-slate-500">{count}</span></div>; })}</div> : caseView === "Tablero" ? <div className="flex gap-4 overflow-x-auto py-3">{statuses.filter((status) => casePage.some((item) => item.status === status)).map((status) => <section key={status} className="w-60 shrink-0"><h2 className="border-b border-slate-200 py-2 text-xs font-semibold text-slate-700"><span className="mr-1.5 inline-block h-2 w-2" style={{ backgroundColor: statusColors[status] }} />{status}<span className="ml-2 font-normal text-slate-400">{visibleCases.filter((item) => item.status === status).length}</span></h2>{casePage.filter((item) => item.status === status).map((item) => <div key={item.id} className="flex items-center gap-1 border-b border-slate-100"><CasePriorityButton client={item.client} active={Boolean(clientGroups.get(item.id)?.priority)} onChange={() => changeClientPriority(item.id)} /><button type="button" onClick={() => { setSelectedCaseId(item.id); setCaseTab("Propiedades"); }} className="min-w-0 flex-1 py-2 text-left hover:underline"><span className="block truncate text-xs font-medium text-slate-800">{item.client}</span><span className="mt-0.5 block text-[10px] text-slate-500">{item.type} · {item.owners.join(", ")}</span></button></div>)}</section>)}</div> : <CaseListTable cases={casePage} clientGroups={clientGroups} onPriority={changeClientPriority} annotationDates={annotationDates} fields={caseFields} columnOrder={resolvedCaseColumnOrder} processTypes={processTypes} statuses={statuses} statusColors={statusColors} onOpen={(id) => { setSelectedCaseId(id); setCaseTab("Propiedades"); }} onOpenTab={openCaseTab} onCaseFieldChange={updateTableCaseField} onStatusChange={requestStatusChange} onCustomValueChange={updateCustomValue} onMoveColumn={(sourceId, targetId) => setCaseColumnOrder(moveCaseColumn(resolvedCaseColumnOrder, sourceId, targetId))} />
            ) : activeSection === "clientes" ? (
              <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead className="bg-[#10263C] text-[10px] uppercase text-white"><tr>{["Cliente", "Cédula", "Ciudad", "Celular", "Contacto alterno", "Correo", "Expedientes"].map((heading) => <th key={heading} className="px-2.5 py-2 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{pageRows(clients).map((item) => <tr key={item.id} className="hover:bg-slate-50"><td className="px-2.5 py-2"><button onClick={() => { setSelectedCaseId(item.id); setCaseTab("Datos del cliente"); }} className="text-left text-xs font-medium text-[#315875] hover:underline">{item.client}</button></td><td className="px-2.5 py-2 text-xs">{item.nationalId || <span className="text-amber-800">Sin cédula</span>}</td><td className="px-2.5 py-2 text-xs">{item.clientCity || "—"}</td><td className="px-2.5 py-2 text-xs">{item.phone || "—"}</td><td className="px-2.5 py-2 text-xs">{item.relativePhone || item.additionalPhones?.[0] || "—"}</td><td className="px-2.5 py-2 text-xs">{item.email || "—"}</td><td className="px-2.5 py-2"><button onClick={() => { setSelectedCaseId(item.id); setCaseTab("Propiedades"); }} className="text-xs text-[#315875] hover:underline">{(clientGroups.get(item.id)?.cases.length ?? 1)} · Abrir expediente</button></td></tr>)}{clients.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-xs text-slate-500">No hay clientes registrados. Crea un caso para registrar un cliente.</td></tr>}</tbody></table></div>
            ) : activeSection === "documentos" ? (
              <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead className="bg-[#10263C] text-[10px] uppercase text-white"><tr>{["Expediente", "Tipo de proceso", "Documentos", "Carpeta", "Acción"].map((heading) => <th key={heading} className="px-2.5 py-2 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{pageRows(documentCases).map((item) => <tr key={item.id} className="hover:bg-slate-50"><td className="px-2.5 py-2"><button onClick={() => { setSelectedCaseId(item.id); setCaseTab("Documentos"); }} className="text-left text-xs font-medium text-[#315875] hover:underline">{item.client}</button></td><td className="px-2.5 py-2 text-xs">{item.type}</td><td className="px-2.5 py-2 text-xs tabular-nums text-slate-600">{documents.filter((document) => document.caseId === item.id).length}</td><td className="px-2.5 py-2 text-xs text-slate-500">{item.driveUrl ? "Carpeta vinculada" : "Sin carpeta"}</td><td className="px-2.5 py-2"><button onClick={() => { setSelectedCaseId(item.id); setCaseTab("Documentos"); }} className="text-xs text-[#315875] hover:underline">{item.driveUrl || documents.some((document) => document.caseId === item.id) ? "Abrir documentos" : "Vincular carpeta"}</button></td></tr>)}{documentCases.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-xs text-slate-500">No hay expedientes para estos filtros.</td></tr>}</tbody></table></div>
            ) : activeSection === "configuracion" ? (
              <ConfigurationPanel
                cases={caseRecords}
                documents={documents}
                statuses={statuses}
                statusColors={statusColors}
                processTypes={processTypes}
                counterparties={counterparties}
                documentCategories={documentCategories}
                caseFields={caseFields}
                activeUser={activeUser}
                setActiveUser={changeLocalUser}
                onStatusColorChange={(status, color) => setStatusColors((current) => ({ ...current, [status]: color }))}
                onAddStatus={(name, color) => { setStatuses((current) => [...current, name]); setStatusColors((current) => ({ ...current, [name]: color })); }}
                onAddType={registerProcessType}
                onAddCounterparty={registerCounterparty}
                onAddDocumentCategory={(name) => setDocumentCategories((current) => [...current, name])}
                onAddCaseField={(name, type, options) => setCaseFields((current) => current.some((field) => field.name.toLocaleLowerCase() === name.toLocaleLowerCase()) ? current : [...current, { id: `CF-${window.crypto.randomUUID()}`, name, type, options }])}
                onAddCaseFieldOption={(id, option) => setCaseFields((current) => current.map((field) => field.id !== id || field.options.some((value) => value.toLocaleLowerCase() === option.toLocaleLowerCase()) ? field : { ...field, options: [...field.options, option] }))}
                onDeleteCaseField={deleteCustomField}
                onDownloadBackup={downloadLocalBackup}
                isCloud={Boolean(cloudSnapshot)}
              />
            ) : null}
            <PageControls total={pageTotal} page={pageIndex} pageSize={pageSize} onPageChange={(index) => setListPage({ key: pageKey, index })} />
          </section>



          {recentCases.length > 0 && <section className="mt-3 border-t border-slate-200 pt-2">
            <h2 className="text-xs font-semibold text-slate-800">Novedades recientes</h2>
            <div className="mt-1 divide-y divide-slate-100">{recentCases.map((item) => {
              const date = annotationDates.get(item.id)!;
              return <button key={item.id} type="button" onClick={() => { setSelectedCaseId(item.id); setCaseTab("Propiedades"); }} className="flex w-full flex-wrap items-center justify-between gap-2 py-1.5 text-left hover:bg-slate-50">
                <span className="text-xs text-slate-800">{item.client} <span className="text-slate-500">· {item.type}</span></span>
                <time dateTime={date} className="text-[10px] tabular-nums text-slate-500">{date.split("-").reverse().join("/")}</time>
              </button>;
            })}</div>
          </section>}
          {activeSection === "casos" && caseView !== "Estadisticas" && casePage.some((item) => tasks.some((task) => task.caseId === item.id && !task.done)) && <section className="mt-3 border-t border-slate-200 pt-2"><h2 className="text-xs font-semibold text-slate-800">Tareas pendientes por expediente</h2><div className="mt-1 divide-y divide-slate-100">{casePage.map((item) => { const pending = tasks.filter((task) => task.caseId === item.id && !task.done); return pending.length ? <button key={item.id} onClick={() => { setSelectedCaseId(item.id); setCaseTab("Tareas"); }} className="flex w-full items-center justify-between gap-2 py-1.5 text-left hover:bg-slate-50"><span className="min-w-0 truncate text-xs text-slate-800">{item.client}</span><span className="shrink-0 text-[10px] text-[#315875]">{pending.length} pendiente{pending.length === 1 ? "" : "s"} · {pending[0].title}</span></button> : null; })}</div></section>}


        </main>
      </div>

      {activeSection === "casos" && caseView === "Lista" && <div ref={fixedCaseScrollRef} aria-label="Desplazamiento horizontal de la tabla de casos" role="region" className="fixed bottom-0 z-30 hidden h-5 overflow-x-auto sm:block border-t border-slate-300 bg-white shadow-[0_-2px_6px_rgba(15,23,42,0.08)]"><div style={{ width: caseTableWidth, height: 1 }} /></div>}

      {showNewTask && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/30 p-3" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowNewTask(false); }}>
        <form role="dialog" aria-modal="true" aria-label="Nueva tarea" onSubmit={createTask} onKeyDown={(event) => { if (event.key === "Escape") setShowNewTask(false); }} className="max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          <header className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-[#10263c]">Nueva tarea</h2>
          </header>
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <label className={cn(caseLabel, "sm:col-span-2")}>Tarea
              <input autoFocus required list="bv-task-title-options" value={newTask.title} onChange={(event) => setNewTask({ ...newTask, title: event.target.value })} className={caseField} placeholder="Buscar o escribir una tarea" />
              <datalist id="bv-task-title-options">{taskTitleOptions.map((title) => <option key={title} value={title} />)}</datalist>
            </label>
            <label className={cn(caseLabel, "sm:col-span-2")}>Caso relacionado
              <select required value={newTask.caseId} onChange={(event) => setNewTask({ ...newTask, caseId: event.target.value })} className={caseField}>
                <option value="">Elegir un expediente</option>
                {caseRecords.map((item) => <option key={item.id} value={item.id}>{item.client} · {item.type} · {item.status}</option>)}
              </select>
            </label>
            <label className={caseLabel}>Responsable
              <select value={newTask.owner} onChange={(event) => setNewTask({ ...newTask, owner: event.target.value })} className={caseField}>
                <option value={juanOwner}>{displayPlatformPerson(juanOwner)}</option><option>Luis Hernando Barrios</option>
              </select>
            </label>
            <label className={caseLabel}>Prioridad
              <select value={newTask.priority} onChange={(event) => setNewTask({ ...newTask, priority: event.target.value as TaskRecord["priority"] })} className={caseField}>
                <option>Alta</option><option>Media</option><option>Baja</option>
              </select>
            </label>
            <label className={caseLabel}>Fecha límite
              <input type="date" value={newTask.dueDate} onChange={(event) => setNewTask({ ...newTask, dueDate: event.target.value })} className={caseField} />
            </label>
            <label className={caseLabel}>Hora (opcional)
              <input type="time" value={newTask.dueTime} onChange={(event) => setNewTask({ ...newTask, dueTime: event.target.value })} className={caseField} />
            </label>
          </div>
          <div className="border-t border-slate-200 px-4 py-3">
            <CaseFormActions onCancel={() => setShowNewTask(false)} submitLabel="Crear tarea" />
          </div>
        </form>
      </div>}

      {showNewCase && <div className="fixed inset-0 z-[60] bg-slate-950/30" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowNewCase(false); }}><form onSubmit={createCase} className="absolute inset-y-0 right-0 flex w-full max-w-[620px] flex-col border-l border-slate-200 bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-slate-200 px-5 py-3"><div><p className="text-[10px] uppercase text-slate-400">Expediente nuevo</p><h2 className="text-base font-semibold text-slate-900">Datos del caso y del cliente</h2></div><button type="button" onClick={() => setShowNewCase(false)} aria-label="Cerrar" className="flex h-8 w-8 items-center justify-center text-xl text-slate-500">×</button></div><div className="flex-1 overflow-y-auto px-5 py-4"><section className="border-b border-slate-200 pb-4"><h3 className="text-xs font-semibold text-slate-800">Información del expediente</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-600 sm:col-span-2">Nombre completo del cliente<input autoFocus required value={newCase.client} onChange={(event) => setNewCase({ ...newCase, client: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm text-slate-900 outline-none focus:border-[#A1805E]" placeholder="Nombres y apellidos" /></label><label className="text-xs text-slate-600">Ciudad del cliente<input value={newCase.clientCity} onChange={(event) => setNewCase({ ...newCase, clientCity: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm" /></label><label className="text-xs text-slate-600">Ciudad del trámite<input value={newCase.filingCity} onChange={(event) => setNewCase({ ...newCase, filingCity: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm" /></label><label className="text-xs text-slate-600">Radicación inicial<input value={newCase.filingNumber} onChange={(event) => setNewCase({ ...newCase, filingNumber: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm" /></label><label className="text-xs text-slate-600">Pestaña del expediente<select value={newCase.stage} onChange={(event) => setNewCase({ ...newCase, stage: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 bg-white px-2 text-sm">{registerStages.map((stage) => <option key={stage.id} value={stage.stored}>{stage.id}</option>)}</select></label><CounterpartyPicker options={counterparties} value={newCase.counterparty} onChange={(counterparty) => setNewCase({ ...newCase, counterparty })} onAdd={registerCounterparty} /><label className="text-xs text-slate-600">Estado inicial<select value={newCase.status} onChange={(event) => setNewCase({ ...newCase, status: event.target.value })} style={{ backgroundColor: statusColors[newCase.status] }} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm text-slate-800">{statuses.map((status) => <option key={status}>{status}</option>)}</select></label><label className="text-xs text-slate-600 sm:col-span-2">Tipo de proceso<select value={newCase.type} onChange={(event) => setNewCase({ ...newCase, type: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 bg-white px-2 text-sm text-slate-800">{processTypes.map((type) => <option key={type}>{type}</option>)}</select></label><div className="flex gap-2 sm:col-span-2"><input value={processTypeDraft} onChange={(event) => setProcessTypeDraft(event.target.value)} className="h-8 min-w-0 flex-1 border border-slate-300 px-2 text-xs" placeholder="Agregar otro tipo de proceso"/><button type="button" onClick={() => { const type = registerProcessType(processTypeDraft); if (type) { setNewCase((item) => ({ ...item, type })); setProcessTypeDraft(""); } }} className="border border-slate-300 px-3 text-xs text-slate-700">+ Agregar tipo</button></div><label className="text-xs text-slate-600 sm:col-span-2">Detalle del asunto<textarea rows={2} value={newCaseSubject} onChange={(event) => setNewCaseSubject(event.target.value)} className="mt-1 block w-full border border-slate-300 p-2 text-xs" /></label><label className="text-xs text-slate-600 sm:col-span-2">Responsable principal<select value={newCase.owner} onChange={(event) => setNewCase({ ...newCase, owner: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 bg-white px-2 text-sm text-slate-800"><option value={juanOwner}>{displayPlatformPerson(juanOwner)}</option><option>Luis Hernando Barrios</option></select></label></div></section><section className="py-4"><h3 className="text-xs font-semibold text-slate-800">Identificación y contacto</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-600">Cédula<input required inputMode="numeric" value={newCase.nationalId} onChange={(event) => setNewCase({ ...newCase, nationalId: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm text-slate-800" placeholder="Número de documento" /></label><label className="text-xs text-slate-600">Celular del cliente<input required type="tel" value={newCase.phone} onChange={(event) => setNewCase({ ...newCase, phone: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm text-slate-800" placeholder="Número de contacto" /></label><label className="text-xs text-slate-600 sm:col-span-2">Correo electrónico<input type="email" value={newCase.email} onChange={(event) => setNewCase({ ...newCase, email: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm text-slate-800" placeholder="correo@ejemplo.com" /></label></div></section><section className="border-t border-slate-200 py-4"><h3 className="text-xs font-semibold text-slate-800">Contacto de familiar cercano</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-600 sm:col-span-2">Nombre del familiar<input value={newCase.relativeName} onChange={(event) => setNewCase({ ...newCase, relativeName: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm text-slate-800" placeholder="Nombre y apellidos" /></label><label className="text-xs text-slate-600">Celular del familiar<input type="tel" value={newCase.relativePhone} onChange={(event) => setNewCase({ ...newCase, relativePhone: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm text-slate-800" placeholder="Número de contacto" /></label><label className="text-xs text-slate-600">Parentesco<select value={newCase.relativeRelationship} onChange={(event) => setNewCase({ ...newCase, relativeRelationship: event.target.value })} className="mt-1 h-9 w-full border border-slate-300 bg-white px-2 text-sm text-slate-800"><option value="">Seleccionar parentesco</option><option>Madre</option><option>Padre</option><option>Hijo/a</option><option>Hermano/a</option><option>Cónyuge</option><option>Otro familiar</option><option>Otro</option></select></label></div></section>{caseFields.length > 0 && <section className="border-t border-slate-200 py-4"><h3 className="text-xs font-semibold text-slate-800">Campos personalizados</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{caseFields.map((field) => <label key={field.id} className="text-xs text-slate-600">{field.name}{field.type === "select" ? <select value={newCaseCustomValues[field.id] ?? ""} onChange={(event) => setNewCaseCustomValues((current) => ({ ...current, [field.id]: event.target.value }))} className="mt-1 h-9 w-full border border-slate-300 bg-white px-2 text-sm"><option value="">Sin definir</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select> : <input type={field.type} step={field.type === "number" ? "any" : undefined} value={newCaseCustomValues[field.id] ?? ""} onChange={(event) => setNewCaseCustomValues((current) => ({ ...current, [field.id]: event.target.value }))} className="mt-1 h-9 w-full border border-slate-300 px-2 text-sm" />}</label>)}</div></section>}</div>{caseFormError && <p role="alert" className="px-5 py-2 text-xs text-red-800">{caseFormError}</p>}<div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3"><button type="button" onClick={() => { setShowNewCase(false); setCaseFormError(""); }} className="px-3 py-2 text-xs text-slate-600">Cancelar</button><button className="bg-[#10263C] px-3 py-2 text-xs font-medium text-white">Crear y abrir expediente</button></div></form></div>}

      {casePendingDeletion && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteCaseId(null); }}><div role="alertdialog" aria-modal="true" aria-labelledby="delete-case-title" className="w-full max-w-md border border-slate-200 bg-white p-5 shadow-xl"><h2 id="delete-case-title" className="text-sm font-semibold text-slate-900">Eliminar expediente</h2><p className="mt-2 text-xs leading-5 text-slate-600">Se retirará <strong>{casePendingDeletion.client}</strong> de los casos activos junto con sus tareas, alertas, pagos y documentos vinculados. La eliminación y el historial anterior quedarán en Actividad.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setDeleteCaseId(null)} className="border border-slate-300 px-3 py-2 text-xs">Cancelar</button><button type="button" onClick={() => deleteCase(casePendingDeletion.id)} className="bg-red-700 px-3 py-2 text-xs font-medium text-white hover:bg-red-800">Eliminar caso</button></div></div></div>}
      {selectedCase && <CaseDetailPanel
        key={selectedCase.id}
        item={selectedCase}
        related={selectedClientGroup?.cases ?? [selectedCase]}
        tab={caseTab}
        statuses={statuses}
        statusColor={statusColors[selectedCase.status]}
        focusDeadline={deadlineEditorCase === selectedCase.id}
        overlayOpen={Boolean(showNewTask || paymentOpen || casePendingDeletion)}
        onTabChange={selectCaseTab}
        onStageChange={(stage) => moveCaseToStage(selectedCase, stage)}
        onStatusChange={(status) => requestStatusChange(selectedCase.id, status)}
        onRelatedCase={(caseId) => openCaseTab(caseId, "Propiedades")}
        onRequestDelete={() => setDeleteCaseId(selectedCase.id)}
        onClose={closeCase}
      >
        {caseTab === "Propiedades" && <CaseProperties
          item={selectedCase}
          today={todayKey}
          fields={caseFields.filter((field) => field.id !== "local_tipo")}
          counterparties={counterparties}
          processTypes={processTypes}
          calendarAlerts={alerts.filter((alert) => alert.caseId === selectedCase.id).sort((a, b) => a.date.localeCompare(b.date))}
          alertTask={tasks.find((task) => task.id === selectedCase.alertTaskId && task.caseId === selectedCase.id)}
          editingDeadline={deadlineEditorCase === selectedCase.id}
          onChange={(patch, action, detail) => updateCase(selectedCase.id, patch, action, detail)}
          onAddAnnotation={(draft) => addCaseNote(selectedCase.id, draft)}
          onAddCounterparty={registerCounterparty}
          onApplyAlertAsTask={() => applyAlertAsTask(selectedCase)}
          onOpenTasks={() => selectCaseTab("Tareas")}
        />}
        {caseTab === "Historial" && <CaseSection title="Historial de cambios">
          {selectedCase.history.length ? <ol className="mt-2 divide-y divide-slate-100">
            {selectedCase.history.map((entry, index) => <li key={entry.at + "-" + index} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-[13px] font-semibold text-slate-800">{entry.action}</p>
                <time className="text-[11px] text-slate-500">{entry.at}</time>
              </div>
              {entry.detail && <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-600">{visibleCaseText(entry.detail)}</p>}
              <p className="mt-1 text-[11px] text-slate-500">{displayPlatformPerson(entry.by)}</p>
            </li>)}
          </ol> : <p className="mt-2 text-xs text-slate-500">Todavía no hay cambios registrados.</p>}
        </CaseSection>}
        {caseTab === "Documentos" && <CaseDocuments
          categories={documentCategories}
          documents={documents.filter((document) => document.caseId === selectedCase.id)}
          driveUrl={selectedCase.driveUrl}
          driveFolderUrl={selectedCase.driveFolderUrl}
          onAddDocument={(draft) => addDocument(selectedCase.id, draft)}
          onSaveDrive={(url) => { if (url !== selectedCase.driveUrl) updateCase(selectedCase.id, { driveUrl: url, ...(googleDriveFolderId(url) ? { driveFolderUrl: "" } : {}) }, "Vinculó carpeta de Drive", url); }}
          onUpload={onDriveUpload ? (file, category) => uploadDocument(selectedCase.id, file, category) : undefined}
          onDownload={onDriveDownload}
        />}
        {caseTab === "Tareas" && <CaseSection title="Tareas del expediente" action={<button type="button" className={casePrimaryButton} onClick={() => {
          setNewTask({ caseId: selectedCase.id, owner: activeUser, title: "", priority: "Media", dueDate: "", dueTime: "" });
          setShowNewTask(true);
        }}>Nueva tarea</button>}>
          <ul className="mt-2 divide-y divide-slate-100">
            {tasks.filter((task) => task.caseId === selectedCase.id).map((task) => <li key={task.id} className="flex items-start justify-between gap-2 py-3">
              <label className="flex min-w-0 items-start gap-2.5">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#16467a]" checked={task.done} aria-label={"Completar tarea " + task.title} onChange={(event) => toggleTask(task, event.target.checked)} />
                <span className="min-w-0">
                  <span className={cn("block break-words text-[13px] font-medium text-slate-800", task.done && "line-through text-slate-500")}>{task.title}</span>
                  <span className="mt-1 block text-[11px] leading-tight text-slate-500">{[displayPlatformPerson(task.owner), task.dueDate ? displayDate(task.dueDate) : "Sin fecha límite", task.dueTime, task.priority].filter(Boolean).join(" · ")}</span>
                </span>
              </label>
              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium", task.done ? "bg-emerald-50 text-emerald-800" : "bg-blue-50 text-blue-800")}>{task.done ? "Completada" : "Pendiente"}</span>
            </li>)}
          </ul>
          {!tasks.some((task) => task.caseId === selectedCase.id) && <p className="mt-2 text-xs text-slate-500">No hay tareas asociadas.</p>}
        </CaseSection>}
        {caseTab === "Pagos" && <>
          <CaseSection title="Honorarios" actionLabel={selectedCase.fees ? "Editar honorarios" : "Agregar honorarios"} renderEditor={(close) => <form aria-label="Editar honorarios" className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            const fees = String(new FormData(event.currentTarget).get("fees") || "").trim();
            if (fees !== selectedCase.fees) updateCase(selectedCase.id, { fees }, "Actualizó honorarios", fees || "Sin definir");
            close();
          }}>
            <label className={caseLabel}>Honorarios acordados<input autoFocus inputMode="numeric" name="fees" defaultValue={selectedCase.fees} className={caseField} placeholder="Valor acordado" /></label>
            <CaseFormActions onCancel={close} />
          </form>}>
            <CaseFacts className="mt-3 sm:grid-cols-3" items={[
              { label: "Honorarios acordados", value: formatCaseAmount(selectedCase.fees, "Por definir") },
              { label: "Cobrado", value: formatCOP(amountValue(selectedCase.paid)) },
              { label: "Saldo", value: showPaymentBalance(outstandingFeeBalance(selectedCase.fees, selectedCase.paid)) },
            ]} />
          </CaseSection>
          <CaseSection title="Abonos" action={<button type="button" className={casePrimaryButton} onClick={() => { setPaymentForm({ caseId: selectedCase.id, amount: "", date: todayKey, note: "" }); setPaymentOpen(true); }}>Registrar abono</button>}>
            <ul className="mt-2 divide-y divide-slate-100">
              {paymentsByCase(selectedCase.id).map((payment) => <li key={payment.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-[13px] font-medium text-slate-800">{payment.note || "Abono"}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500"><time dateTime={payment.date}>{displayDate(payment.date)}</time> · {displayPlatformPerson(payment.by)}</p>
                </div>
                <p className="shrink-0 text-xs font-semibold tabular-nums text-[#10263c]">{formatCOP(payment.amount)}</p>
              </li>)}
            </ul>
            {!paymentsByCase(selectedCase.id).length && <p className="mt-2 text-xs text-slate-500">No hay abonos registrados.</p>}
          </CaseSection>
        </>}
        {caseTab === "Datos del cliente" && <>
          <CaseContactDetails item={selectedCase} onChange={(patch, action, detail) => updateCase(selectedCase.id, patch, action, detail)} />
          <AdditionalPhones phones={selectedCase.additionalPhones ?? []} labels={selectedCase.additionalPhoneLabels} primary={selectedCase.phone} relative={selectedCase.relativePhone} onSave={(additionalPhones) => {
            const additionalPhoneLabels = Object.fromEntries(Object.entries(selectedCase.additionalPhoneLabels ?? {}).filter(([phone]) => additionalPhones.includes(phone)));
            updateCase(selectedCase.id, { additionalPhones, additionalPhoneLabels }, "Actualizó teléfonos adicionales", "Datos del cliente");
          }} />
          <HistoryLaborPassword caseId={selectedCase.id} />
        </>}
      </CaseDetailPanel>}
    </div>
  );
}


