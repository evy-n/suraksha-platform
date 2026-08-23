// =====================================================================
// PAGE HEADER
// Har internal page ke top pe use hota hai — icon + title + optional
// description + optional right-side action, saath mein entrance motion.
// Isse har page ko individually redesign kiye bina bhi ek consistent,
// designed feel milta hai.
// =====================================================================
import React from 'react';
import { motion } from 'framer-motion';

export default function PageHeader({ icon: Icon, title, description, action }) {
  return (
    <motion.div
      className="page-header"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {Icon && (
        <div className="page-header-icon">
          <Icon size={22} />
        </div>
      )}
      <div className="page-header-text">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </motion.div>
  );
}
