
import { useNavigate } from 'react-router-dom';
import './SafetyResources.css';

function SafetyResources() {
  const navigate = useNavigate();

  const resources = [
    {
      icon: '🛡️',
      title: 'Self-Defence Tips',
      description: 'Learn simple ways to stay alert and protect yourself.',
      tips: [
        'Stay aware of your surroundings.',
        'Keep your phone accessible during travel.',
        'Avoid isolated and poorly lit places when possible.',
        'Trust your instincts and move towards a safer public place.',
        'Keep emergency contacts easily accessible.',
      ],
    },
    {
      icon: '🔐',
      title: 'Cyber Safety',
      description: 'Protect your identity and stay safe online.',
      tips: [
        'Never share passwords or OTPs.',
        'Use strong and unique passwords.',
        'Avoid clicking suspicious links.',
        'Keep your social media accounts private.',
        'Save evidence of online harassment and report it.',
      ],
    },
    {
      icon: '⚖️',
      title: 'Legal Awareness',
      description: 'Know where to seek legal support and assistance.',
      tips: [
        'You can report harassment or violence to the police.',
        'Preserve messages, screenshots and other evidence.',
        'Seek legal assistance when you need guidance.',
        'Contact the National Legal Services Authority for legal aid.',
      ],
    },
    {
      icon: '🚆',
      title: 'Travel Safety',
      description: 'Make your journeys more prepared and comfortable.',
      tips: [
        'Share your journey details with someone you trust.',
        'Check your route before starting your journey.',
        'Use verified transport services.',
        'Keep your phone charged.',
        'Stay in well-lit and populated areas whenever possible.',
      ],
    },
  ];

  const helplines = [
    {
      title: 'Emergency Helpline',
      number: '112',
      description: 'Police, fire and other emergency assistance.',
    },
    {
      title: 'Women Helpline',
      number: '181',
      description: 'Support and assistance for women in distress.',
    },
    {
      title: 'Cyber Crime Helpline',
      number: '1930',
      description: 'Report cybercrime and financial cyber fraud.',
    },
    {
      title: 'Legal Aid Helpline',
      number: '15100',
      description: 'Access legal aid and assistance.',
    },
  ];

  return (
    <div className="resources-page">

      <nav className="resources-navbar">
        <h2>NIRBHAYARAKSHA</h2>

        <button onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>
      </nav>

      <main className="resources-container">

        <div className="resources-heading">
          <span className="resources-tag">
            KNOWLEDGE IS POWER
          </span>

          <h1>Safety Resources</h1>

          <p>
            Information, guidance and support to help you
            stay informed, prepared and confident.
          </p>
        </div>

        {/* HELPLINES */}

        <section className="helplines-section">
          <div className="resources-section-heading">
            <h2>Emergency Helplines</h2>
            <p>Important numbers to remember when you need help.</p>
          </div>

          <div className="helpline-grid">
            {helplines.map((item, index) => (
              <div className="helpline-card" key={index}>
                <h3>{item.title}</h3>

                <h2>{item.number}</h2>

                <p>{item.description}</p>

                <a href={`tel:${item.number}`}>
                  Call Now →
                </a>
              </div>
            ))}
          </div>

          <p className="helpline-note">
            Helpline availability and services may vary.
            In an immediate emergency in India, call 112.
          </p>
        </section>

        {/* RESOURCE CARDS */}

        <section className="resource-cards-section">
          <div className="resources-section-heading">
            <h2>Explore Safety Guides</h2>
            <p>Useful information for everyday situations.</p>
          </div>

          <div className="resource-grid">
            {resources.map((resource, index) => (
              <article className="resource-card" key={index}>
                <div className="resource-icon">
                  {resource.icon}
                </div>

                <h3>{resource.title}</h3>

                <p>{resource.description}</p>

                <ul>
                  {resource.tips.map((tip, tipIndex) => (
                    <li key={tipIndex}>{tip}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* OFFICIAL SUPPORT */}

        <section className="official-support">
          <h2>Need More Information?</h2>

          <p>
            Visit official government websites for additional
            information, support and complaint services.
          </p>

          <div className="official-links">
            <a
              href="https://www.india.gov.in/"
              target="_blank"
              rel="noreferrer"
            >
              National Portal of India ↗
            </a>

            <a
              href="https://cybercrime.gov.in/"
              target="_blank"
              rel="noreferrer"
            >
              Cyber Crime Reporting Portal ↗
            </a>

            <a
              href="https://nalsa.gov.in/"
              target="_blank"
              rel="noreferrer"
            >
              National Legal Services Authority ↗
            </a>
          </div>
        </section>

        <div className="resources-footer-note">
          <span>💜</span>
          Stay informed. Stay prepared. Stay safe.
        </div>

      </main>
    </div>
  );
}

export default SafetyResources;

