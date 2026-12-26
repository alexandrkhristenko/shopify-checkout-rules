import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';
import {ACTIVATION_FIELDS, activationsOf, applyActivations} from '../../../shared/activation.js';
import {adminRequest, messageOf, saveMetafield} from '../../../shared/admin.js';
import {parseStored, validateForm} from '../../../shared/rules.js';

const KEY = 'rules';

/** @typedef {import('../../../shared/rules.js').Form} Form */
/** @typedef {import('../../../shared/rules.js').Rules} Rules */

export default async () => {
  render(<AppHome />, document.body);
};

async function load() {
  const data = await adminRequest(
    `query AppHome {
      shop { id metafield(namespace: "$app", key: "${KEY}") { value } }
      ${ACTIVATION_FIELDS}
    }`,
  );
  return {
    shopId: data.shop.id,
    ...parseStored(data.shop.metafield?.value),
    activations: activationsOf(data),
  };
}

/** @param {Rules} rules */
const wantedActivations = (rules) => ({
  'unit-limit': rules.max_units !== undefined,
  'delivery-rule': rules.hidden_delivery !== undefined,
  'payment-rule': rules.hidden_payment !== undefined,
});

/** @param {{heading: string, isSet: boolean, enabled?: boolean, children: any}} props */
function Rule({heading, isSet, enabled, children}) {
  return (
    <s-section heading={heading}>
      <s-stack gap="base">
        <s-stack direction="inline">
          {!isSet && <s-badge>Off</s-badge>}
          {isSet && enabled && <s-badge tone="success">Active</s-badge>}
          {isSet && !enabled && <s-badge tone="warning">Not active</s-badge>}
        </s-stack>
        {children}
      </s-stack>
    </s-section>
  );
}

function AppHome() {
  const [store, setStore] = useState(/** @type {Awaited<ReturnType<typeof load>> | null} */ (null));
  const [form, setForm] = useState(/** @type {Form} */ ({units: '', delivery: '', payment: ''}));
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [notice, setNotice] = useState(
    /** @type {{tone: 'critical' | 'success', text: string} | null} */ (null),
  );
  const {rules, errors, valid} = validateForm(form);
  const shown = showErrors ? errors : {};

  const fail = (/** @type {unknown} */ error) => setNotice({tone: 'critical', text: messageOf(error)});

  useEffect(() => {
    load().then((loaded) => {
      setStore(loaded);
      setForm(loaded.form);
      if (!loaded.valid) fail('A part of the saved rules is not valid, so it does not apply.');
    }, fail);
  }, []);

  /** @param {Partial<Form>} change */
  const edit = (change) => {
    setForm((current) => ({...current, ...change}));
    setNotice(null);
  };

  async function save() {
    if (!store) return;
    if (!valid) {
      setShowErrors(true);
      fail('Correct the marked fields.');
      return;
    }
    setSaving(true);
    try {
      await saveMetafield(store.shopId, KEY, 'json', JSON.stringify(rules));
      // Read the state again: the merchant can also turn rules off in the store settings.
      await applyActivations((await load()).activations, wantedActivations(rules));
      const saved = await load();
      setStore(saved);
      setForm(saved.form);
      setShowErrors(false);
      setNotice({tone: 'success', text: 'Rules saved.'});
    } catch (error) {
      fail(error);
    }
    setSaving(false);
  }

  if (!store) {
    return (
      <s-page heading="Checkout Rules">
        {notice ? (
          <s-banner tone={notice.tone}>{notice.text}</s-banner>
        ) : (
          <s-spinner accessibilityLabel="Loading" />
        )}
      </s-page>
    );
  }

  return (
    <s-page heading="Checkout Rules">
      {notice && <s-banner tone={notice.tone}>{notice.text}</s-banner>}
      <s-paragraph>
        The rules apply to orders with a bulky product. Mark products as bulky on their pages. Leave
        a field empty to turn its rule off.
      </s-paragraph>
      <Rule
        heading="Unit limit"
        isSet={store.form.units !== ''}
        enabled={store.activations['unit-limit']?.enabled}
      >
        <s-number-field
          label="Most bulky units in one order"
          details="Counts all bulky products together."
          min={1}
          step={1}
          inputMode="numeric"
          value={form.units}
          error={shown.units}
          disabled={saving}
          onInput={(event) => edit({units: event.currentTarget.value})}
        />
      </Rule>
      <Rule
        heading="Delivery"
        isSet={store.form.delivery !== ''}
        enabled={store.activations['delivery-rule']?.enabled}
      >
        <s-text-area
          label="Delivery methods to hide"
          details="One name per line, exactly as in checkout. The last available method always stays."
          rows={3}
          value={form.delivery}
          error={shown.delivery}
          disabled={saving}
          onInput={(event) => edit({delivery: event.currentTarget.value})}
        />
      </Rule>
      <Rule
        heading="Payment"
        isSet={store.form.payment !== ''}
        enabled={store.activations['payment-rule']?.enabled}
      >
        <s-text-area
          label="Payment methods to hide"
          details="One name per line, for example: Cash on Delivery (COD). The last available method always stays."
          rows={3}
          value={form.payment}
          error={shown.payment}
          disabled={saving}
          onInput={(event) => edit({payment: event.currentTarget.value})}
        />
      </Rule>
      <s-stack direction="inline">
        <s-button variant="primary" loading={saving} onClick={save}>
          Save rules
        </s-button>
      </s-stack>
    </s-page>
  );
}
