// Page parts (BETA-060-DESIGN; DESIGN.md "The rules on one page"): the one page header, the one card,
// the one setting row and the one link. They are the look of Settings › Notifications and Appearance
// as parts. Classes only (components.css; 08 §4 CSP). Text from another party is never passed here
// as markup; callers hand React text (I-5).
import { useId, type AnchorHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { Icon } from './brand.js';
import { cx, safeHref } from './util.js';

export interface PageHeaderProps {
  readonly title: ReactNode;
  /** One sentence. */
  readonly lead?: ReactNode;
  /** The page's actions, on the right (under the text on a narrow window). */
  readonly actions?: ReactNode;
  readonly className?: string;
}

/** The one header of a page: its only h1, one sentence, its actions. */
export function PageHeader({ title, lead, actions, className }: PageHeaderProps): ReactElement {
  return (
    <header className={cx('al-pagehead', className)}>
      <div className="al-pagehead-text">
        <h1 className="al-text-title-1">{title}</h1>
        {lead === undefined ? null : <p className="al-text-body al-muted">{lead}</p>}
      </div>
      {actions === undefined ? null : <div className="al-pagehead-acts">{actions}</div>}
    </header>
  );
}

export interface CardProps {
  /** The group's name, above the card (an h2). Without it, give `label`. */
  readonly title?: ReactNode;
  /** The section's accessible name when no title shows. */
  readonly label?: string;
  /** The card is a list of rows: no padding, a hairline between them. */
  readonly rows?: boolean;
  readonly className?: string;
  readonly children?: ReactNode;
}

/** A group: its name, then one flat card. Never put a card inside a card. */
export function Card({ title, label, rows = false, className, children }: CardProps): ReactElement {
  const id = useId();
  return (
    <section
      className={cx('al-group', className)}
      aria-labelledby={title === undefined ? undefined : id}
      aria-label={title === undefined ? label : undefined}
    >
      {title === undefined ? null : (
        <h2 id={id} className="al-group-title al-text-label">
          {title}
        </h2>
      )}
      <div className={cx('al-group-card', rows && 'is-rows')}>{children}</div>
    </section>
  );
}

export interface SettingRowProps {
  readonly title: ReactNode;
  /** One line of explanation. */
  readonly description?: ReactNode;
  /** A decorative icon before the text. */
  readonly icon?: ReactNode;
  /** Where it stands: a StatusChip, or plain words. */
  readonly status?: ReactNode;
  /** One control: a button, a switch track, a choice bar. Not with `href`. */
  readonly control?: ReactNode;
  /** The whole row opens this page of the app. */
  readonly href?: string;
  /** Extra lines under the explanation (Under the hood, an error). */
  readonly children?: ReactNode;
  readonly className?: string;
}

/** One setting: its name and one line on the left, one control or status on the right. */
export function SettingRow({
  title,
  description,
  icon,
  status,
  control,
  href,
  children,
  className,
}: SettingRowProps): ReactElement {
  const inside = (
    <>
      {icon === undefined ? null : (
        <span className="al-setrow-ic" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="al-setrow-text">
        <span className="al-setrow-title al-text-body">{title}</span>
        {description === undefined || description === '' ? null : (
          <span className="al-setrow-desc al-text-body-sm">{description}</span>
        )}
        {children}
      </span>
      {status === undefined ? null : (
        <span className="al-setrow-state al-text-body-sm">{status}</span>
      )}
      {control === undefined ? null : <span className="al-setrow-ctl">{control}</span>}
    </>
  );
  if (href === undefined) return <div className={cx('al-setrow', className)}>{inside}</div>;
  return (
    <a className={cx('al-setrow is-link', className)} href={safeHref(href)}>
      {inside}
      <Icon name="chevron-right" size={16} className="al-setrow-go" />
    </a>
  );
}

export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly href: string;
  /** Opens outside the app, in a new tab, and says so with an icon. */
  readonly external?: boolean;
}

/** The one link. It goes somewhere; something that does something is a Button. */
export function Link({ external, href, className, children, ...rest }: LinkProps): ReactElement {
  return (
    <a
      {...rest}
      href={safeHref(href)}
      className={cx('al-link', className)}
      {...(external === true ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {children}
      {external === true ? <Icon name="external-link" size={14} /> : null}
    </a>
  );
}
