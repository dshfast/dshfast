/** Keep menu focus and document-level keyboard handlers across fixture renders. */
import { createDocumentPortal } from "@deepseek-ai/dsh-client-ui-renderer/src/client/document-portal.tsx";

const DocumentPortal = createDocumentPortal(document);
export const useDocumentPortal = () => DocumentPortal;
