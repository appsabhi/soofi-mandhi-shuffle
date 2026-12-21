import { motion } from "framer-motion";
import mandhiAsset from "../assets/mandhi.png";

/**
 * Hidden Mandhi chicken platter.
 *
 * Uses a dedicated non-animated centering wrapper around `.mandhi-gold-ring`
 * so Framer Motion's `scale` transform NEVER overrides CSS `translateX(-50%)`.
 * This guarantees the gold highlight ring is ALWAYS dead-center around the
 * exact winning Mandhi platter.
 */
export default function FoodAsset({
  visible,
  highlight = false,
  x = 0,
  y = 0,
  scale = 1,
  ownerId,
  zIndex = 8,
}) {
  return (
    <motion.div
      className="food-anchor"
      style={{ zIndex }}
      initial={false}
      animate={{
        x,
        y,
        opacity: visible ? 1 : 0,
        scale: visible ? scale : scale * 0.9,
      }}
      transition={{
        x: { duration: 0 },
        y: { duration: 0 },
        opacity: { duration: visible ? 0.3 : 0.2, ease: "easeOut" },
        scale: { duration: visible ? 0.42 : 0.2, ease: [0.22, 1, 0.36, 1] },
      }}
      data-food-owner={ownerId}
    >
      {highlight && (
        <div className="mandhi-gold-ring-wrap" aria-hidden="true">
          <motion.div
            className="mandhi-gold-ring"
            initial={{ opacity: 0, scale: 0.78 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
      )}
      <div className="food-inner">
        <img
          className="mandhi-image"
          src={mandhiAsset}
          alt="Premium Mandhi plated chicken"
          draggable="false"
        />
      </div>
    </motion.div>
  );
}
