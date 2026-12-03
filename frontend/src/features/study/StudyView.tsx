import { useEffect, useRef, useState } from 'react';
import { LuArrowLeft, LuArrowUp, LuBookOpen, LuFileText, LuLoaderCircle, LuMessageSquare, LuPlus, LuRefreshCw, LuSparkles, LuSquare } from 'react-icons/lu';
import { api, ApiError } from '../../api/client';
import { streamChat } from '../../api/chat';
import { documentsApi } from '../../api/documents';
import { DocumentSources } from '../documents/DocumentSources';
import { readySelection } from '../documents/presentation';
import type { DocumentItem } from '../documents/types';
import { historyApi } from '../history/api';
import type { ChatMessage, ChatSession, CitationSource } from '../history/types';
import { CitationPdfPage } from './CitationPdfPage';
import './study.css';

interface Props {
  workspaceId: string;
  initialSessionId?: string;
  onBack: () => void;
  onOpenDocuments: () => void;
}

function errorMessage(cause: unknown) {
  if (cause instanceof ApiError) {
    if (cause.status === 401) return 'Phiên đăng nhập đã hết hạn. Đăng nhập lại ở tab khác rồi thử tải lại.';
    const detail = cause.detail as { message?: string };
    if (typeof detail?.message === 'string') return detail.message;
  }
  return cause instanceof Error ? cause.message : 'Không tải được dữ liệu. Vui lòng thử lại.';
}

function sessionUrl(workspaceId: string, sessionId: string) {
  const params = new URLSearchParams({ workspace: workspaceId, session: sessionId });
  window.history.replaceState(null, '', `#study?${params}`);
}

function CitationButton({ citation, index, onOpen }: {
  citation: CitationSource;
  index: number;
  onOpen: (source: CitationSource) => void;
}) {
  const page = citation.page_number ? ` · Trang ${citation.page_number}` : '';
  const label = `Nguồn ${index}: ${citation.document_title}${page}`;
  return <button type="button" className="study-citation-marker" aria-label={label}
    title={label} onClick={() => onOpen(citation)}>{index}</button>;
}

function MessageContent({ message, onOpen }: {
  message: ChatMessage;
  onOpen: (source: CitationSource) => void;
}) {
  return message.role === 'assistant' ? message.content.split(/(\[\d+\])/g).map((part, position) => {
    const index = position % 2 ? Number(part.slice(1, -1)) : 0;
    const citation = message.sources[index - 1];
    return citation ? <CitationButton key={position} citation={citation} index={index} onOpen={onOpen} /> : part;
  }) : message.content;
}

export function StudyView({ workspaceId, initialSessionId, onBack, onOpenDocuments }: Props) {
  const [name, setName] = useState('Sổ tay môn học');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [sessionId, setSessionId] = useState(initialSessionId || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [activeAnswerId, setActiveAnswerId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'sources' | 'chat'>('chat');
  const [revision, setRevision] = useState(0);
  const [source, setSource] = useState<CitationSource | null>(null);
  const [sourceError, setSourceError] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const mounted = useRef(true);
  const pending = useRef(false);
  const stream = useRef<AbortController | null>(null);
  const popup = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stream.current?.abort(); };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    Promise.all([
      api.listWorkspaces(), documentsApi.list(workspaceId),
      historyApi.listWorkspaceSessions(workspaceId),
      initialSessionId ? historyApi.getSessionDetail(initialSessionId) : Promise.resolve(null),
    ]).then(([workspaces, docs, page, detail]) => {
      if (!active) return;
      const workspace = workspaces.find(item => item.id === workspaceId);
      if (!workspace) throw new Error('Không tìm thấy sổ tay môn học.');
      if (detail && detail.workspace_id !== workspaceId) throw new Error('Hội thoại không thuộc sổ tay này.');
      setName(workspace.name); setDocuments(docs); setSessions(page.items); setHasMore(page.hasMore);
      if (detail) {
        setSessionId(detail.id); setMessages(detail.messages);
        const lastQuestion = detail.messages.filter(item => item.role === 'user').at(-1);
        setSelected(readySelection(docs, lastQuestion?.sources.map(item => item.document_id) || []));
      }
    }).catch(cause => { if (active) setError(errorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [workspaceId, initialSessionId, revision]);

  useEffect(() => {
    const element = log.current;
    if (element && element.scrollHeight - element.scrollTop - element.clientHeight < 220) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (!source) return;
    popup.current?.showModal();
    const controller = new AbortController();
    let localUrl = '';
    setPdfUrl(''); setSourceError('');
    // Fetch first so deleted/private/version-changed sources get a useful error outside the iframe.
    documentsApi.status(source.document_id).then(async item => {
      if (item.status !== 'ready' || item.document_version !== source.document_version) {
        throw new Error('Nguồn đã thay đổi hoặc không còn sẵn sàng.');
      }
      const response = await fetch(documentsApi.fileUrl(item.id), {
        credentials: 'include', signal: controller.signal,
      });
      if (!response.ok) throw new Error('Không mở được nguồn. Tài liệu đã bị xóa hoặc bạn không còn quyền truy cập.');
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      localUrl = URL.createObjectURL(blob);
      setPdfUrl(localUrl);
    }).catch(cause => { if (!controller.signal.aborted) setSourceError(errorMessage(cause)); });
    return () => { controller.abort(); if (localUrl) URL.revokeObjectURL(localUrl); };
  }, [source]);

  async function openSession(id: string) {
    if (pending.current) return;
    pending.current = true; setLoading(true); setError('');
    try {
      const detail = id ? await historyApi.getSessionDetail(id) : null;
      if (!mounted.current) return;
      if (detail && detail.workspace_id !== workspaceId) throw new Error('Hội thoại không thuộc sổ tay.');
      setSessionId(id); setMessages(detail?.messages || []);
      if (detail) {
        const last = detail.messages.filter(item => item.role === 'user').at(-1);
        setSelected(readySelection(documents, last?.sources.map(item => item.document_id) || []));
      }
      sessionUrl(workspaceId, id);
    } catch (cause) { if (mounted.current) setError(errorMessage(cause)); }
    finally { pending.current = false; if (mounted.current) setLoading(false); }
  }

  async function send() {
    const query = draft.trim();
    const ids = readySelection(documents, selected);
    if (pending.current || loading || !query || query.length > 4000 || !ids.length) return;
    pending.current = true; setBusy(true); setError('');
    const controller = new AbortController(); stream.current = controller;
    const temporaryId = crypto.randomUUID();
    let optimistic = false;
    let completed = false;
    let currentId = sessionId;
    const updateAnswer = (patch: Partial<ChatMessage>) => {
      if (mounted.current) setMessages(values => values.map(item => item.id === temporaryId ? { ...item, ...patch } : item));
    };
    try {
      if (!currentId) {
        const created = await historyApi.createSession({ workspace_id: workspaceId });
        currentId = created.id;
        if (!mounted.current) return;
        setSessionId(currentId); setSessions(values => [created, ...values]);
        sessionUrl(workspaceId, currentId);
      }
      if (controller.signal.aborted) return;
      const now = new Date().toISOString();
      const base = { session_id: currentId, created_at: now, sources: [], status: 'completed' as const };
      setActiveAnswerId(temporaryId);
      setMessages(values => [...values,
        { ...base, id: crypto.randomUUID(), role: 'user', content: query },
        { ...base, id: temporaryId, role: 'assistant', content: '', status: 'interrupted' },
      ]);
      optimistic = true;
      let answer = '';
      for await (const event of streamChat(currentId, {
        workspace_id: workspaceId, document_ids: ids, query, mode: 'strict',
      }, controller.signal)) {
        if (!mounted.current) return;
        if (event.event === 'citations') updateAnswer({ sources: event.data.citations });
        if (event.event === 'token') { answer += event.data.text; updateAnswer({ content: answer }); }
        if (event.event === 'done') { completed = true; updateAnswer({ status: 'completed' }); }
      }
      if (completed && mounted.current) setDraft('');
    } catch (cause) {
      if (mounted.current) {
        updateAnswer({ status: controller.signal.aborted ? 'interrupted' : 'error' });
        setError(controller.signal.aborted ? 'Đã dừng trả lời. Nội dung đã nhận được giữ lại.' : errorMessage(cause));
      }
    } finally {
      // Reload server truth to avoid duplicating optimistic messages on a failed POST.
      // If the connection is lost, keep received text; never automatically resend.
      if (mounted.current && optimistic && !controller.signal.aborted) {
        try {
          const detail = await historyApi.getSessionDetail(currentId);
          if (mounted.current) setMessages(detail.messages);
        } catch { /* Keep the local transcript until a manual reload. */ }
      }
      if (mounted.current) {
        historyApi.listWorkspaceSessions(workspaceId).then(page => {
          if (mounted.current) { setSessions(page.items); setHasMore(page.hasMore); }
        }).catch(() => {});
        setActiveAnswerId(null); setBusy(false); composer.current?.focus();
      }
      pending.current = false; stream.current = null;
    }
  }

  return <section className="study-page" aria-labelledby="study-title">
    <header className="study-header">
      <div className="study-title-group">
        <button type="button" className="study-back" onClick={onBack} aria-label="Về Sổ tay môn học">
          <LuArrowLeft size={19} aria-hidden="true" />
        </button>
        <div><h1 id="study-title">{name}</h1><p>Không gian học tập môn học</p></div>
      </div>
    </header>
    <div className="study-panel-switch" role="group" aria-label="Khu vực học tập">
      <button type="button" aria-pressed={panel === 'sources'} aria-controls="study-sources-panel" onClick={() => setPanel('sources')}>
        <LuFileText size={16} aria-hidden="true" /> Tài liệu
      </button>
      <button type="button" aria-pressed={panel === 'chat'} aria-controls="study-chat-panel" onClick={() => setPanel('chat')}>
        <LuMessageSquare size={16} aria-hidden="true" /> Hỏi đáp AI
      </button>
    </div>
    <div className="study-grid" data-panel={panel}><aside className="study-sidebar" id="study-sources-panel">
      <DocumentSources documents={documents} selectedIds={selected} onChange={setSelected} loading={loading}
        actions={<>
          <button type="button" onClick={onOpenDocuments} title="Quản lý tài liệu" aria-label="Quản lý tài liệu">
            <LuPlus size={18} aria-hidden="true" />
          </button>
          <button type="button" title="Tải lại nguồn" aria-label="Tải lại nguồn" disabled={busy || loading} onClick={async () => {
        try { const docs = await documentsApi.list(workspaceId); if (mounted.current) { setDocuments(docs); setSelected(readySelection(docs, selected)); } }
        catch (cause) { if (mounted.current) setError(errorMessage(cause)); }
          }}><LuRefreshCw size={16} aria-hidden="true" /></button>
        </>} />
    </aside><section className="study-chat" id="study-chat-panel" aria-label="Trợ lý AI">
      <header className="study-panel-heading">
        <h2><LuSparkles size={19} aria-hidden="true" /> Trợ lý AI</h2>
        <button className="study-primary" type="button" onClick={() => void openSession('')} disabled={busy || loading}>
          <LuPlus size={16} aria-hidden="true" /> Hội thoại mới
        </button>
      </header>
      <div className="study-session-picker"><label htmlFor="study-session">Cuộc hội thoại</label>
        <select id="study-session" value={sessionId} disabled={busy || loading}
          onChange={event => void openSession(event.target.value)}>
          <option value="">Hội thoại mới</option>
          {!!sessionId && !sessions.some(item => item.id === sessionId) && <option value={sessionId}>Hội thoại đang mở</option>}
          {sessions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        {hasMore && <button type="button" disabled={busy || loading} onClick={async () => {
          try { const page = await historyApi.listWorkspaceSessions(workspaceId, { offset: sessions.length });
            if (mounted.current) { setSessions(values => [...values, ...page.items]); setHasMore(page.hasMore); }
          } catch (cause) { if (mounted.current) setError(errorMessage(cause)); }
        }}>Tải thêm hội thoại</button>}
      </div>
      <div className="study-messages" ref={log} role="log" aria-label="Tin nhắn" aria-live="off">
        {loading && <p role="status">Đang tải cuộc hội thoại…</p>}
        {!loading && !messages.length && <div className="study-empty">
          <h2>Hỏi từ tài liệu của bạn</h2>
          <p>Chọn nguồn tài liệu, sau đó đặt câu hỏi. Câu trả lời và nguồn trích dẫn sẽ được lưu trong lịch sử.</p></div>}
        {messages.map(message => <article key={message.id} className={`study-message ${message.role}`}>
          <header className="study-message-author">
            {message.role === 'assistant' && <span aria-hidden="true"><LuSparkles size={14} /></span>}
            <strong>{message.role === 'user' ? 'Bạn' : 'Trợ lý AI'}</strong>
          </header>
          {message.id === activeAnswerId && message.status === 'interrupted' && !message.content
            ? <div className="study-answer-loader" role="status" aria-label="Đang tạo câu trả lời">
                <LuLoaderCircle size={20} aria-hidden="true" />
              </div>
            : <p>{message.content ? <MessageContent message={message} onOpen={setSource} />
              : 'Chưa nhận được nội dung trả lời.'}</p>}
          {message.role === 'assistant' && message.status !== 'completed' &&
            (message.id !== activeAnswerId || message.status === 'error') && <small>
            {message.status === 'error' ? 'Lỗi khi trả lời' : 'Chưa hoàn tất'}
          </small>}
        </article>)}
      </div>
      {error && <div className="study-feedback"><div role="alert"><p>{error}</p>
        <button type="button" disabled={busy || loading}
          onClick={() => sessionId ? void openSession(sessionId) : setRevision(value => value + 1)}>Tải lại hội thoại</button>
      </div></div>}
      <form className="study-composer" onSubmit={event => { event.preventDefault(); void send(); }}>
        <div className="study-input-surface">
          <button className="study-composer-action" type="button" onClick={onOpenDocuments}
            title="Quản lý tài liệu" aria-label="Quản lý tài liệu"><LuPlus size={21} aria-hidden="true" /></button>
          <textarea ref={composer} id="study-question" aria-label="Câu hỏi của bạn" aria-describedby="study-provider-note"
            value={draft} maxLength={4000} rows={1} disabled={busy}
          placeholder="Hỏi về tài liệu đã chọn…"
          onChange={event => setDraft(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault(); event.currentTarget.form?.requestSubmit();
            }
          }} />
          {busy ? <button key="stop" className="study-composer-action study-primary" type="button"
            aria-label="Dừng trả lời" title="Dừng trả lời" onClick={event => {
            event.preventDefault(); stream.current?.abort();
          }}><LuSquare size={16} aria-hidden="true" /></button>
            : <button key="send" className="study-composer-action study-primary" type="submit"
              aria-label="Gửi câu hỏi" title="Gửi câu hỏi"
              disabled={loading || !draft.trim() || !readySelection(documents, selected).length}>
              <LuArrowUp size={20} aria-hidden="true" /></button>}
        </div>
        <p className="study-help" id="study-provider-note">Câu hỏi và các đoạn nguồn liên quan được gửi đến nhà cung cấp AI.</p>
      </form>
    </section></div>
    <dialog ref={popup} className="study-source-dialog" onClose={() => setSource(null)} aria-labelledby="study-source-title">
      <header><h2 id="study-source-title">{source?.document_title}</h2>
        <button type="button" autoFocus onClick={() => popup.current?.close()}>Đóng nguồn</button></header>
      {!sourceError && <blockquote>{source?.snippet}</blockquote>}
      {sourceError ? <p role="alert">{sourceError}</p> : pdfUrl
        ? source?.page_number
          ? <CitationPdfPage key={pdfUrl} url={pdfUrl} pageNumber={source.page_number} snippet={source.snippet} />
          : <iframe title="Tài liệu PDF nguồn" src={pdfUrl} />
        : <p role="status">Đang mở tài liệu…</p>}
    </dialog>
  </section>;
}
