import { useEffect, useState } from 'react';
import { Magic } from 'react-bootstrap-icons';
import styles from '../QuickAdd.module.scss';

const PROCESSING_MESSAGES = [
    { title: 'Reading your note or receipt', detail: 'Looking for names, amounts, and transaction details.' },
    { title: 'Extracting your transactions', detail: 'Making sense of each payment, expense, or income.' },
    { title: 'Matching the details', detail: 'Working through categories, dates, and payment methods.' },
    { title: 'Putting your drafts together', detail: 'Getting the details ready for you to review.' },
    { title: 'Still working on your transactions', detail: 'Longer notes and receipts can take a little more time.' },
];

function QuickAddProcessing() {
    const [messageIndex, setMessageIndex] = useState(0);

    useEffect(() => {
        if (messageIndex === PROCESSING_MESSAGES.length - 1) return undefined;
        const timer = setTimeout(() => setMessageIndex(messageIndex + 1), 4000);
        return () => clearTimeout(timer);
    }, [messageIndex]);

    const message = PROCESSING_MESSAGES[messageIndex];

    return (
        <div className={styles.processing}>
            <div className={styles.processingHeader}>
                <span className={styles.processingIcon} aria-hidden="true"><Magic size={20} /></span>
                <span className={styles.processingEyebrow}>AI is working</span>
                <span className={styles.processingDots} aria-hidden="true"><i /><i /><i /></span>
            </div>
            <div className={styles.processingMessage} role="status" aria-live="polite" aria-atomic="true">
                <strong key={messageIndex}>{message.title}</strong>
                <p>{message.detail}</p>
            </div>
            <div className={styles.processingShimmer} aria-hidden="true"><span /></div>
            <small>Nothing is saved until you review and confirm.</small>
        </div>
    );
}

export default QuickAddProcessing;
