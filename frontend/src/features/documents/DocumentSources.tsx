import type { DocumentItem } from './types';
import { readySelection, statusLabels } from './presentation';
import './documents.css';

interface Props {
  documents: DocumentItem[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  actions?: ReactNode;
}

/** Controlled source picker for Phúc. Parent owns loading and the request source snapshot. */
export function DocumentSources({ documents, selectedIds, onChange, loading, error, onRetry, actions }: Props) {
  const [query, setQuery] = useState('');
  const selected = readySelection(documents, selectedIds);
  const ready = documents.filter(item => item.status === 'ready');
  const visible = documents.filter(item => item.title.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')));
  return <section className="document-sources" aria-label="Nguồn tài liệu" aria-busy={loading}>
    <header className="study-panel-heading"><h2>Nguồn tài liệu</h2><div>{actions}</div></header>
    <div className="study-source-tools">
    <label className="study-source-search"><LuSearch size={16} aria-hidden="true" />
      <input type="search" aria-label="Tìm nguồn tài liệu" placeholder="Tìm tài liệu…"
        value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    {!!ready.length && <button type="button" onClick={() => onChange(
      selected.length === ready.length ? [] : ready.map(item => item.id)
    )}>{selected.length === ready.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả nguồn sẵn sàng'}</button>}
    </div>
    <div className="study-source-list">
    {loading && <p role="status">Đang tải nguồn…</p>}
    {error && <p role="alert">{error} {onRetry && <button onClick={onRetry}>Thử lại</button>}</p>}
    {!loading && !error && !visible.length && <p>{documents.length ? 'Không tìm thấy tài liệu phù hợp.' : 'Chưa có tài liệu. Hãy tải PDF ở Tài liệu của tôi.'}</p>}
    {visible.map(item => <label key={item.id} className={selected.includes(item.id) ? 'source-choice selected' : 'source-choice'}>
      <input type="checkbox" checked={selected.includes(item.id)} disabled={item.status !== 'ready'}
        onChange={event => onChange(event.target.checked ? [...selected, item.id]
          : selected.filter(value => value !== item.id))} />
      <LuFileText size={16} aria-hidden="true" />
      <span>{item.title}<small>{item.page_count ? `${item.page_count} trang · ` : ''}{statusLabels[item.status]}</small></span>
    </label>)}
    </div>
    <footer className="study-source-footer" aria-live="polite">
      <LuInfo size={16} aria-hidden="true" /> Đang sử dụng {selected.length} tài liệu
    </footer>
  </section>;
}
import { useState, type ReactNode } from 'react';
import { LuFileText, LuInfo, LuSearch } from 'react-icons/lu';
