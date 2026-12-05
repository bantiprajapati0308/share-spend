import { useNavigate } from 'react-router-dom';
import { BarChartLineFill, ChevronRight } from 'react-bootstrap-icons';
import styles from '../styles/YearlyReport.module.scss';

function YearlyReportBanner() {
  const navigate = useNavigate();
  const year = new Date().getFullYear();

  return (
    <button
      type="button"
      className={styles.reportBanner}
      onClick={() => navigate('/yearly-report')}
      aria-label={`Open ${year} Yearly Master Report`}
    >
      <span className={styles.bannerIcon}><BarChartLineFill size={22} /></span>
      <span className={styles.bannerCopy}>
        <span className={styles.bannerTitle}>
          <span>{year} Yearly Master Report</span>
          <span className={styles.bannerBadge}>VIEW ALL</span>
        </span>
        <span className={styles.bannerSubtitle}>Explore annual cashflow and category insights · Tap to open</span>
      </span>
      <ChevronRight className={styles.bannerChevron} size={22} />
    </button>
  );
}

export default YearlyReportBanner;
