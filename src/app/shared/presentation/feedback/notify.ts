import Swal, { type SweetAlertIcon } from 'sweetalert2';

/** The outcome of an action the person just took. */
export type NoticeTone = 'success' | 'danger' | 'info' | 'warning';

const ICON: Record<NoticeTone, SweetAlertIcon> = {
  success: 'success',
  danger: 'error',
  info: 'info',
  warning: 'warning',
};

const TITLE: Record<NoticeTone, string> = {
  success: 'Listo',
  danger: 'No se pudo completar',
  info: 'Aviso',
  warning: 'Atención',
};

/** Shows an action's outcome as a SweetAlert, in the same orange as the primary button. */
export function notify(tone: NoticeTone, text: string): Promise<unknown> {
  return Swal.fire({
    icon: ICON[tone],
    title: TITLE[tone],
    text,
    confirmButtonText: 'Entendido',
    confirmButtonColor: '#c2410c',
  });
}
