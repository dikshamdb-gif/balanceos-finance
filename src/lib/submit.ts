/**
 * Preview windows and embedded frames often block native form submission, and then a Save click
 * does nothing at all. Submit buttons are therefore handled here: same validation, same onSubmit,
 * without the browser's own submission. Enter in a field clicks the submit button, so it works too.
 */
export function handleSubmitClicks(doc: Document = document) {
  doc.addEventListener(
    'click',
    (e) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      const form = button?.form;
      if (!button || !form || button.type !== 'submit' || button.disabled) return;
      e.preventDefault();
      if (!form.noValidate && !form.reportValidity()) return;
      form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: button }));
    },
    true
  );
}
