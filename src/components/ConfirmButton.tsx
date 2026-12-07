'use client';
export default function ConfirmButton({ message, children, className, formAction }: { message: string; children: React.ReactNode; className?: string; formAction: (fd: FormData) => void | Promise<void> }) {
  return <button type="submit" className={className} formAction={formAction} formNoValidate onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>{children}</button>;
}
