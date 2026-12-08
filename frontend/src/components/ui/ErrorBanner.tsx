import { renderAppError } from './errorUtils';

export function ErrorBanner({ error, onClose }: { error: unknown; onClose?: () => void }) {
  return <>{renderAppError(error, onClose)}</>;
}
