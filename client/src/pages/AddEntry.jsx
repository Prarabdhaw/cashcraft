import { useState } from 'react';
import History from '../components/History.jsx';
import TransactionForm from '../components/TransactionForm.jsx';

export default function AddEntry({ meta }) {
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  return (
    <>
      <h1>Add income or expenditure</h1>
      <TransactionForm meta={meta} onSaved={refresh} />
      <History meta={meta} version={version} onChange={refresh} />
    </>
  );
}
