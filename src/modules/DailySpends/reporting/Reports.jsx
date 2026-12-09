import { useState } from 'react';
import YearlyMasterReport from './YearlyMasterReport';
import styles from './Reports.module.scss';

function Reports() {
  const [activeTab, setActiveTab] = useState('yearly');

  return (
    <div className={styles.reportsPage}>
      <div className={styles.tabs} role="tablist" aria-label="Reports">
        <button
          type="button"
          id="yearly-expenses-tab"
          role="tab"
          aria-selected={activeTab === 'yearly'}
          aria-controls="yearly-expenses-panel"
          className={`${styles.tab} ${activeTab === 'yearly' ? styles.activeTab : ''}`}
          onClick={() => setActiveTab('yearly')}
        >
          Yearly Expenses
        </button>
        <button
          type="button"
          id="monthly-comparison-tab"
          role="tab"
          aria-selected={activeTab === 'monthly'}
          aria-controls="monthly-comparison-panel"
          className={`${styles.tab} ${activeTab === 'monthly' ? styles.activeTab : ''}`}
          onClick={() => setActiveTab('monthly')}
        >
          Monthly Comparison
        </button>
      </div>

      {activeTab === 'yearly' ? (
        <div id="yearly-expenses-panel" role="tabpanel" aria-labelledby="yearly-expenses-tab">
          <YearlyMasterReport />
        </div>
      ) : (
        <section
          id="monthly-comparison-panel"
          className={styles.comingSoon}
          role="tabpanel"
          aria-labelledby="monthly-comparison-tab"
        >
          <h1>Monthly Comparison</h1>
          <p>Coming soon</p>
        </section>
      )}
    </div>
  );
}

export default Reports;
