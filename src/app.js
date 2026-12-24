import * as ReactDOM from 'react-dom';
import React from 'react';
import { Provider } from 'mobx-react';

import 'styles/main.scss';
import 'styles/antd-reset.scss';

import STORE from 'store';
import Dreamview from 'components/Dreamview';
import { loadNavigation } from 'store/navigation';

// Install policy before mounting the sidebar, opening sockets or restoring URLs.
const root = document.getElementById('root');
loadNavigation().then((policy) => {
  STORE.options.configureNavigation(policy);
  ReactDOM.render(
    <Provider store={STORE}>
      <Dreamview />
    </Provider>,
    root,
  );
}, (error) => {
  ReactDOM.render(
    <div role="alert" className="plugin-error-state">
      <strong>Could not load the Dreamview navigation policy</strong>
      <span>{error.message}</span>
      <button type="button" onClick={() => window.location.reload()}>Retry</button>
    </div>,
    root,
  );
});
