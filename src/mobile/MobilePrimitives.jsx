import {
    AutoFixHighOutlined,
    BadgeOutlined,
    ChatBubbleOutlineOutlined,
    ChevronRight,
    DataObjectOutlined,
    GroupsOutlined,
    ImageOutlined,
    MenuBookOutlined,
    PersonOutlined,
    SearchOutlined,
    TerminalOutlined,
} from '@mui/icons-material';

export const SECTION_ICONS = {
    0: PersonOutlined,
    1: ChatBubbleOutlineOutlined,
    2: BadgeOutlined,
    3: TerminalOutlined,
    4: MenuBookOutlined,
    5: ImageOutlined,
    6: GroupsOutlined,
    7: AutoFixHighOutlined,
    8: DataObjectOutlined,
};

export function SectionIcon({ value, className = '' }) {
    const Icon = SECTION_ICONS[value] ?? PersonOutlined;
    return <Icon className={`m-icon ${className}`} aria-hidden="true" />;
}

export function Chevron({ className = 'xs' }) {
    return <ChevronRight className={`m-icon ${className}`} aria-hidden="true" />;
}

export function Group({ label, count, children }) {
    return (
        <section className="m-group">
            {label && (
                <div className="m-label">
                    <span>{label}</span>
                    {count != null && <span className="m-count">{count}</span>}
                </div>
            )}
            {children}
        </section>
    );
}

export function Panel({ children, flush = false, pad = false, className = '' }) {
    return (
        <div className={`m-panel${flush ? ' flush' : ''}${pad ? ' pad' : ''}${className ? ` ${className}` : ''}`}>
            {children}
        </div>
    );
}

/**
 * A tappable row. When `action` is provided the row becomes a container with a separate trailing
 * button, so a control is never nested inside another button.
 */
export function Row({
    title,
    sub,
    meta,
    lead,
    onClick,
    action,
    chevron = true,
    danger = false,
    titleExtra,
}) {
    const body = (
        <>
            {lead && <span className={`m-lead${lead.tone ? ` ${lead.tone}` : ''}`}>{lead.node}</span>}
            <span className="m-grow">
                <span className="m-row-title">
                    {title}
                    {titleExtra}
                </span>
                {sub != null && <span className="m-row-sub">{sub}</span>}
            </span>
            {meta && <span className="m-row-meta">{meta}</span>}
            {chevron && <Chevron />}
        </>
    );

    if (action) {
        return (
            <div className={`m-row${danger ? ' danger' : ''}`}>
                <button
                    className="m-grow"
                    onClick={onClick}
                    style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0, textAlign: 'left' }}
                >
                    {body}
                </button>
                {action}
            </div>
        );
    }

    return (
        <button className={`m-row${danger ? ' danger' : ''}`} onClick={onClick} disabled={!onClick}>
            {body}
        </button>
    );
}

export function ListRow({ title, sub, meta, index, onClick, action, lead, chevron = true }) {
    return (
        <div className="m-listrow">
            {lead}
            <button
                className="m-grow"
                onClick={onClick}
                style={{ display: 'block', textAlign: 'left', minWidth: 0 }}
            >
                <span className="m-row-title">
                    {index != null && <span className="m-idx">#{index}</span>}
                    {title}
                </span>
                {sub != null && <span className="m-row-sub">{sub}</span>}
            </button>
            {meta && <span className="m-meta">{meta}</span>}
            {action || (chevron ? <Chevron /> : null)}
        </div>
    );
}

export function Label({ children, count }) {
    return (
        <div className="m-label">
            <span>{children}</span>
            {count != null && <span className="m-count">{count}</span>}
        </div>
    );
}

export function SectionLede({ hint, actions }) {
    return (
        <div className="m-lede">
            <span>{hint}</span>
            {actions && <div className="m-actions">{actions}</div>}
        </div>
    );
}

export function SearchField({ value, onChange, placeholder, inputRef, onKeyDown }) {
    return (
        <label className="m-search">
            <SearchOutlined className="m-icon sm" aria-hidden="true" />
            <input
                aria-label={placeholder}
                inputMode="search"
                onChange={(event) => onChange?.(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder={placeholder}
                ref={inputRef}
                type="search"
                value={value}
            />
        </label>
    );
}

export function TagRow({ tags, max = 4 }) {
    if (!tags?.length) return null;
    return (
        <div className="m-tagrow">
            {tags.slice(0, max).map((tag) => <span className="m-tag" key={tag}>{tag}</span>)}
        </div>
    );
}

export function Empty({ icon, title, children, actions }) {
    return (
        <div className="m-empty">
            {icon}
            {title && <strong style={{ color: 'var(--m-text)', fontSize: 13.5 }}>{title}</strong>}
            <span>{children}</span>
            {actions && <div className="m-bottom-actions" style={{ width: '100%' }}>{actions}</div>}
        </div>
    );
}

export function estimateTokens(value) {
    if (!value) return 0;
    return Math.max(1, Math.round(String(value).length / 4));
}

export function previewText(value, length = 120) {
    if (!value) return 'Not set';
    const flat = String(value).replace(/\s+/g, ' ').trim();
    return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

export function greetingTitle(value, index) {
    if (!value) return `Greeting #${index + 1}`;
    const flat = String(value).replace(/[*"“”]/g, '').replace(/\s+/g, ' ').trim();
    return flat.slice(0, 44) + (flat.length > 44 ? '…' : '');
}
