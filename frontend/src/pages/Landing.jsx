import { Link } from "react-router-dom";
import { Header, Footer } from "../components/Public";
import HomeJourney from "../components/HomeJourney";
import { FREE_FEATURES, PREMIUM_FEATURES } from "../components/Premium";
import { t } from "../lib/i18n";

export default function Landing() {
  return (
    <div className="hs-landing">
      <Header />

      <main className="hs-main">
        {/* HERO */}
        <section className="hs-hero">
          <div className="hs-hero-left">
            <span className="hs-eyebrow">{t("A LITTLE LESS TO CARRY")}</span>
            <h1>{t("A calmer home starts together.")}</h1>
            <p className="hs-hero-description">
              {t(
                "Organize household tasks, share responsibilities and make invisible work visible. Build a more balanced everyday life with HomeSync."
              )}
            </p>
            <Link to="/register" className="hs-button">
              {t("Get started — it's free →")}
            </Link>
            <p className="hs-hero-note">{t("A shared space for every kind of family.")}</p>
          </div>

          <div className="hs-preview" aria-hidden="true">
            <div className="hs-preview-top">
              <span className="hs-date">{t("YOUR SHARED SPACE")}</span>
              <span className="hs-preview-badge">{t("Preview")}</span>
            </div>
            <h2>{t("A little more balance.")}</h2>
            <p>{t("See what needs doing, together.")}</p>
            <div className="hs-task hs-task-dark">
              <strong>{t("Do the laundry")}</strong>
              <span>{t("Household chore · In progress")}</span>
            </div>
            <div className="hs-task hs-task-green">
              <strong>{t("Prepare dinner")}</strong>
              <span>{t("Daily task · To do")}</span>
            </div>
            <div className="hs-task hs-task-purple">
              <strong>{t("Plan the weekend")}</strong>
              <span>{t("Mental load · Upcoming")}</span>
            </div>
            <div className="hs-summary">{t("One home. Shared responsibilities.")}</div>
          </div>
        </section>

        {/* FEATURES */}
        <section className="hs-features">
          <h2>{t("Everything a shared home needs.")}</h2>
          <p>{t("Less chasing. Less reminding. More being a family.")}</p>
          <div className="hs-feature-grid">
            <article className="hs-feature hs-feature-white">
              <h3>{t("Share the doing")}</h3>
              <p>
                {t("Assign household chores, set deadlines and keep track of completed tasks.")}
              </p>
            </article>
            <article className="hs-feature hs-feature-lav">
              <h3>{t("Share the remembering")}</h3>
              <p>
                {t(
                  "Share planning, remembering and organizing, not just physical household tasks."
                )}
              </p>
            </article>
            <article className="hs-feature hs-feature-green">
              <h3>{t("See the bigger picture")}</h3>
              <p>{t("Use a shared calendar and workload insights to find a better balance.")}</p>
            </article>
          </div>
        </section>

        <HomeJourney />

        {/* HOW IT WORKS */}
        {/* <section className="hs-steps">
          <h2>
            {t("A calmer home,")}
            <br />
            {t("in three small steps.")}
          </h2>
          <div>
            <strong>{t("Create your family")}</strong>
            <p>{t("Create a shared space and invite your family members.")}</p>
          </div>
          <div>
            <strong>{t("Make a plan")}</strong>
            <p>{t("Add household tasks and the planning behind them.")}</p>
          </div>
          <div>
            <strong>{t("Find your balance")}</strong>
            <p>{t("Understand responsibilities and share the workload.")}</p>
          </div>
        </section> */}

        {/* MENTAL LOAD */}
        {/* <section className="hs-mental">
          <h2>{t("Not all work looks like work.")}</h2>
          <p>
            {t(
              "Remembering appointments. Planning meals. Organizing schedules. These invisible responsibilities are part of everyday family life. HomeSync helps make them visible, so they can be shared more fairly."
            )}
          </p>
          <span>{t("PLANNING / REMEMBERING / ORGANIZING / COORDINATING")}</span>
        </section> */}

        {/* PRICING */}
        <section className="hs-features" id="pricing">
          <h2>{t("Start free. Grow when you're ready.")}</h2>
          <p>
            {t("One plan covers the whole family. Payments are handled securely by Halyk ePay.")}
          </p>
          <div className="hs-plan-grid">
            <article className="hs-feature hs-feature-white hs-plan">
              <h3>{t("Free")}</h3>
              <strong className="hs-plan-price">0 ₸</strong>
              <p>{t("For every family, forever")}</p>
              <ul>
                {FREE_FEATURES.map(f => (
                  <li key={f}>{t(f)}</li>
                ))}
              </ul>
              <Link to="/register" className="hs-button hs-button-light">
                {t("Get started")}
              </Link>
            </article>
            <article className="hs-feature hs-feature-green hs-plan">
              <h3>{t("Premium")}</h3>
              <strong className="hs-plan-price">
                2 990 ₸ <small>{t("/ 30 days")}</small>
              </strong>
              <p>{t("Everything in Free, plus:")}</p>
              <ul>
                {PREMIUM_FEATURES.map(f => (
                  <li key={f}>{t(f)}</li>
                ))}
              </ul>
              <Link to="/register" className="hs-button">
                {t("Start free, upgrade anytime")}
              </Link>
            </article>
          </div>
        </section>

        {/* CALL TO ACTION */}
        {/* <section className="hs-cta">
          <h2>{t("A lighter home starts here.")}</h2>
          <p>{t("Start with one task. Build a little more balance, together.")}</p>
          <Link to="/register" className="hs-button hs-button-green">
            {t("Create your family →")}
          </Link>
        </section> */}
      </main>

      <Footer />
    </div>
  );
}
