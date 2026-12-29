import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {OrderDetails} from '../../../shared/OrderDetails.jsx';

export default async () => {
  render(<Extension />, document.body);
};

function Extension() {
  return (
    <OrderDetails
      lines={shopify.lines.value}
      appMetafields={shopify.appMetafields.value}
      deliveryGroups={shopify.deliveryGroups.value}
      owner="cart"
      translate={(key, options) => shopify.i18n.translate(key, options)}
    />
  );
}
