import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';
import {adminRequest, messageOf, saveMetafield} from '../../../shared/admin.js';

const KEY = 'bulky';

export default async () => {
  render(<BulkyProduct />, document.body);
};

/** @param {string} id */
async function load(id) {
  const {product} = await adminRequest(
    `query BulkyProduct($id: ID!) {
      product(id: $id) { metafield(namespace: "$app", key: "${KEY}") { value } }
    }`,
    {id},
  );
  return product?.metafield?.value === 'true';
}

function BulkyProduct() {
  const productId = shopify.data.selected[0].id;
  const [bulky, setBulky] = useState(false);
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    load(productId).then(
      (stored) => {
        setBulky(stored);
        setStatus('ready');
      },
      (error) => {
        setMessage(messageOf(error));
        setStatus('failed');
      },
    );
  }, [productId]);

  async function save() {
    setStatus('saving');
    try {
      await saveMetafield(productId, KEY, 'boolean', String(bulky));
      setStatus('saved');
    } catch (error) {
      setMessage(messageOf(error));
      setStatus('error');
    }
  }

  return (
    <s-admin-block heading="Bulky product">
      {status === 'loading' && <s-spinner accessibilityLabel="Loading" />}
      {(status === 'failed' || status === 'error') && (
        <s-banner tone="critical">{message}</s-banner>
      )}
      {status !== 'loading' && status !== 'failed' && (
        <s-stack gap="base">
          <s-checkbox
            label="This product is bulky"
            details="The rules from the Checkout Rules app apply to orders with this product."
            checked={bulky}
            disabled={status === 'saving'}
            onChange={(event) => {
              setBulky(event.currentTarget.checked);
              setStatus('ready');
            }}
          />
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button variant="primary" loading={status === 'saving'} onClick={save}>
              Save
            </s-button>
            {status === 'saved' && <s-text tone="success">Saved.</s-text>}
          </s-stack>
        </s-stack>
      )}
    </s-admin-block>
  );
}
