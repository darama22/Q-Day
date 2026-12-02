import './styles.css';
import './layout.css';
import './paper-theme.css';
import './nav';
import { initI18n, lang, onLangChange } from './i18n';

/**
 * Contribute page (design preview). Prefills the form from links such as
 * contribute.html?type=data&ref=hardware:google-willow-2024 and validates input,
 * but does not send anything yet.
 */
initI18n();
const L = (en: string, es: string) => (lang() === 'es' ? es : en);
const form = document.getElementById('cform') as HTMLFormElement;
const status = document.getElementById('c-status')!;
const refInput = document.getElementById('c-ref') as HTMLInputElement;
const refHint = document.getElementById('ref-hint')!;

const params = new URLSearchParams(location.search);
const type = params.get('type');
if (type && ['data', 'letter', 'experiment'].includes(type)) (document.querySelector(`input[name="type"][value="${type}"]`) as HTMLInputElement).checked = true;
const ref = params.get('ref');
if (ref) refInput.value = ref.slice(0, 500);

function hint(): void {
  const t = (form.elements.namedItem('type') as RadioNodeList).value;
  refHint.textContent =
    t === 'data' ? L('e.g. hardware:google-willow-2024 (filled in automatically from “report”)', 'p. ej. hardware:google-willow-2024 (se rellena solo desde «avisar»)')
    : t === 'experiment' ? L('Paste the permalink of your circuit from Figure 2 of the paper.', 'Pega el enlace permanente de tu circuito de la Figura 2 del artículo.')
    : L('Section of the paper you are commenting on, e.g. § 03.', 'Sección del artículo que comentas, p. ej. § 03.');
}
form.addEventListener('change', hint);
onLangChange(hint);
hint();

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const orcid = form.elements.namedItem('orcid') as HTMLInputElement;
  const invalid = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')].find((el) => !el.checkValidity());
  if (invalid) {
    invalid.focus();
    status.textContent = invalid === orcid
      ? L('ORCID format: 0000-0000-0000-0000', 'Formato ORCID: 0000-0000-0000-0000')
      : L('Please complete the required fields.', 'Completa los campos obligatorios.');
    return;
  }
  status.textContent = L('Preview only: nothing was sent. Sending will be enabled when the site is published.', 'Solo vista previa: no se ha enviado nada. El envío se activará cuando la web esté publicada.');
});
