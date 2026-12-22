/**
 * Surya Vara Prasad N — Local Resume AI Agent (Client-Side Hybrid RAG)
 * -------------------------------------------------------------------
 * Runs 100% locally in the browser with zero external API keys or network calls.
 * Pipeline:
 *   1. Dynamic Indexing   — builds structured chunks from /data/*.json + skills DOM
 *   2. Intent & Entities  — detects intent, resolves follow-up pronouns from memory
 *   3. Hybrid Retrieval   — BM25-lite lexical scoring + synonym expansion + entity boost
 *   4. Grounded Synthesis — structured answer with inline citations, metrics & guardrails
 *   5. Follow-up Planner  — suggests context-aware next questions
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SuryaLocalAgent = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const STOP_WORDS = new Set([
        'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
        'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should',
        'can', 'could', 'may', 'might', 'must', 'of', 'at', 'by', 'for', 'with',
        'about', 'against', 'between', 'into', 'through', 'during', 'before',
        'after', 'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out', 'on',
        'off', 'over', 'under', 'again', 'further', 'then', 'once', 'here', 'there',
        'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more',
        'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same',
        'so', 'than', 'too', 'very', 's', 't', 'just', 'don', 'now', 'me', 'my',
        'i', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'it', 'its', 'they',
        'them', 'their', 'what', 'which', 'who', 'whom', 'this', 'that', 'these',
        'those', 'am', 'tell', 'know', 'give', 'show', 'please', 'explain', 'does',
        'surya', 'vara', 'prasad', 'nesanuru', 'his', 'him'
    ]);

    const SYNONYMS = {
        genai: ['generative ai', 'llm', 'llms', 'gpt', 'gpt-4', 'gpt-4o', 'bedrock', 'llama', 'openai', 'claude'],
        rag: ['retrieval', 'augmented', 'hybrid search', 'vector', 'pinecone', 'milvus', 'bm25', 'reranking', 'cross-encoder', 'chunking', 'embeddings', 'citation', 'hallucination'],
        agent: ['agentic', 'agents', 'multi-agent', 'langgraph', 'langchain', 'llamaindex', 'tool-calling', 'hitl', 'workflow', 'autonomous', 'code sentry'],
        llmops: ['ragas', 'langsmith', 'guardrails', 'observability', 'eval', 'evaluation', 'pii', 'rbac', 'redis', 'caching', 'latency', 'cost', 'routing', 'fallback'],
        frontend: ['react', 'next.js', 'nextjs', 'typescript', 'javascript', 'es6', 'tailwind', 'html5', 'css3', 'd3', 'd3.js', 'figma', 'jest', 'responsive', 'micro frontends', 'ui', 'component'],
        backend: ['python', 'fastapi', 'node', 'node.js', 'rest', 'graphql', 'apollo', 'microservices', 'serverless', 'lambda', 'streaming', 'sse', 'api', 'apis'],
        vector: ['pinecone', 'milvus', 'elasticsearch', 'faceted', 'semantic', 'hybrid', 'search', 'embeddings', 'redis'],
        cloud: ['aws', 'amazon', 'bedrock', 'lambda', 'docker', 'jenkins', 'github actions', 'ci/cd', 'cicd', 'vercel', 'git', 'devops'],
        hp: ['tenarai', 'smartstore', 'dq', 'governance', 'workbench', 'hpdaas', 'manuals', 'mttt'],
        caterpillar: ['cat', 'onward', 'machinery', 'troubleshooting', 'bulk', 'cart', '500'],
        tcs: ['tata', 'bed bath', 'beyond', 'bbb', 'clip', 'furniture', 'retail', 'elasticsearch', 'workshop', 'workshops'],
        infoscan: ['advanced infoscan', 'intern', 'internship', 'productivity', 'd3'],
        cert: ['certification', 'certifications', 'certificate', 'certified', 'aws', 'aip-c01', 'mla-c01', 'ibm', 'anthropic', 'claude', 'meta', 'hugging face', 'deeplearning'],
        contact: ['email', 'mail', 'phone', 'mobile', 'number', 'call', 'whatsapp', 'reach', 'linkedin', 'github', 'leetcode', 'resume', 'cv', 'location', 'bengaluru', 'bangalore', 'city'],
        education: ['degree', 'college', 'university', 'jntu', 'anantapur', 'btech', 'b.tech', 'coursework', 'dsa', 'deep learning', 'study'],
        metrics: ['impact', 'results', 'numbers', 'kpi', 'accuracy', 'latency', 'ttft', 'mttt', 'cost', 'speed', 'faster', 'reduction', 'saved', 'achievement', 'achievements', 'highlights'],
        codesentry: ['code sentry', 'pull request', 'pr', 'code review', 'llama 3', 'fine-tuned', 'fine tuning', 'github actions', 'ci/cd'],
    };

    const TERM_TO_GROUPS = {};
    for (const [group, words] of Object.entries(SYNONYMS)) {
        TERM_TO_GROUPS[group] = TERM_TO_GROUPS[group] || [];
        TERM_TO_GROUPS[group].push(group);
        for (const w of words) {
            for (const tok of tokenize(w, false)) {
                TERM_TO_GROUPS[tok] = TERM_TO_GROUPS[tok] || [];
                if (!TERM_TO_GROUPS[tok].includes(group)) TERM_TO_GROUPS[tok].push(group);
            }
        }
    }

    function normalize(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/[`'’"“”]/g, '')
            .replace(/[^a-z0-9+.#\-/\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function tokenize(text, dropStop = true) {
        const cleaned = normalize(text);
        if (!cleaned) return [];
        const raw = cleaned.split(/[\s,/]+/).map(t => t.replace(/^[.\-]+|[.\-]+$/g, '')).filter(Boolean);
        return dropStop ? raw.filter(t => t.length > 1 && !STOP_WORDS.has(t)) : raw;
    }

    function expandQuery(query) {
        const baseTokens = tokenize(query, true);
        const rawNorm = normalize(query);
        const expanded = new Set(baseTokens);
        const activeGroups = new Set();

        for (const tok of baseTokens) {
            const groups = TERM_TO_GROUPS[tok];
            if (groups) {
                for (const g of groups) {
                    activeGroups.add(g);
                    expanded.add(g);
                }
            }
        }
        // Check multi-word synonym triggers directly
        for (const [group, words] of Object.entries(SYNONYMS)) {
            if (rawNorm.includes(group)) {
                activeGroups.add(group);
                expanded.add(group);
            }
            for (const w of words) {
                if (w.includes(' ') && rawNorm.includes(w)) {
                    activeGroups.add(group);
                    expanded.add(group);
                    tokenize(w, true).forEach(t => expanded.add(t));
                }
            }
        }
        return { baseTokens, expanded: Array.from(expanded), activeGroups: Array.from(activeGroups), rawNorm };
    }

    function cleanMd(str) {
        return String(str || '').replace(/\*\*(.+?)\*\*/g, '$1').trim();
    }

    function buildKnowledgeBase(content, domSkills) {
        const docs = [];
        const profile = (content && content.profile) || {};
        const experience = ((content && content.experience && content.experience.experience) || []).filter(e => e.visible !== false);
        const projects = ((content && content.projects && content.projects.projects) || []).filter(p => p.visible !== false);
        const certs = ((content && content.certifications && content.certifications.certifications) || []).filter(c => c.visible !== false);
        const achievements = ((content && content.achievements && content.achievements.achievements) || []).filter(a => a.visible !== false);

        const pushDoc = (doc) => {
            const fullText = [doc.title, doc.section, doc.keywords || '', doc.text].join(' ');
            const tokens = tokenize(fullText, true);
            const tf = {};
            for (const t of tokens) tf[t] = (tf[t] || 0) + 1;
            docs.push({
                ...doc,
                tokens,
                tf,
                len: tokens.length || 1,
                normTitle: normalize(doc.title),
                normText: normalize(fullText),
            });
        };

        // 1. Profile & Summary
        pushDoc({
            id: 'profile-summary',
            section: 'About',
            anchor: '#about',
            entity: 'profile',
            title: 'Professional Summary & Career Progression',
            keywords: 'summary bio overview about experience years 5.2 full-stack ai engineer genai agentic rag bengaluru india',
            text: profile.about || 'Full-Stack AI Engineer with 5.2 years of experience building Generative AI applications, enterprise RAG systems, AI agents, and high-performance web platforms for HP, Caterpillar, and Bed Bath & Beyond.',
            meta: { role: profile.role, years: profile.experienceYears || '5.2+', location: profile.location || 'Bengaluru, India' }
        });

        // 2. Contact & Links
        const c = profile.contact || {};
        pushDoc({
            id: 'contact-info',
            section: 'Contact',
            anchor: '#contact',
            entity: 'contact',
            title: 'Contact Details, Links & Resume',
            keywords: 'email phone number call whatsapp linkedin github leetcode resume cv location bengaluru bangalore contact reach hire',
            text: `Email: ${c.email || 'suryavaraprasad.dev@gmail.com'}. Phone/WhatsApp: ${c.phoneDisplay || '+91 70132 73710'}. Location: ${profile.location || 'Bengaluru, India'} (IST, UTC+5:30). LinkedIn: ${c.linkedin || 'https://www.linkedin.com/in/surya-nesanuru/'}. GitHub: ${c.github || 'https://github.com/SuryaNesanuru'}. LeetCode: ${c.leetcode || 'https://leetcode.com/u/SuryaNesanuru/'}. Printable resume available at resume.html.`,
        });

        // 3. Education
        pushDoc({
            id: 'education',
            section: 'About',
            anchor: '#about',
            entity: 'education',
            title: 'Education & Self-Taught Foundations',
            keywords: 'education degree b.tech btech ce jntu anantapur university college dsa data structures algorithms deep learning computer science',
            text: 'B.Tech in CE from Jawaharlal Nehru Technological University (JNTU), Anantapur. Supplemented with self-taught advanced coursework in Computer Science, Data Structures & Algorithms, and Deep Learning.',
        });

        // 4. Experience entries
        for (const exp of experience) {
            const period = exp.periodText || `${exp.start || ''}${exp.end ? ' to ' + exp.end : ' – Present'}`;
            const entity = /hp/i.test(exp.company) ? 'hp'
                : /caterpillar/i.test(exp.company) ? 'caterpillar'
                : /tcs|bed bath/i.test(exp.company) ? 'tcs'
                : 'infoscan';
            pushDoc({
                id: `exp-${entity}`,
                section: 'Experience',
                anchor: '#experience',
                entity,
                title: `${exp.role} — ${exp.company}`,
                date: exp.yearLabel || period,
                keywords: [exp.company, exp.role, exp.location, ...(exp.tags || [])].join(' '),
                text: `${exp.role} at ${exp.company} (${exp.yearLabel || period}). ${(exp.bullets || []).map(cleanMd).join(' ')}`,
                raw: exp,
            });
        }

        // 5. Projects (including dedicated SmartStore & DQ Workbench splits!)
        for (const p of projects) {
            const entity = /smartstore/i.test(p.title) ? 'hp-smartstore'
                : /governance/i.test(p.title) ? 'hp-dq'
                : /caterpillar/i.test(p.title) ? 'caterpillar'
                : /code sentry/i.test(p.title) ? 'codesentry'
                : /bed bath/i.test(p.title) ? 'tcs'
                : 'infoscan';
            pushDoc({
                id: `proj-${entity}`,
                section: 'Projects',
                anchor: '#projects',
                entity,
                title: p.title,
                date: p.badge || '',
                keywords: [p.title, p.badge, ...(p.tags || [])].join(' '),
                text: `${p.title} (${p.badge || 'Project'}). ${p.description} Tech stack: ${(p.tags || []).join(', ')}.`,
                raw: p,
            });
        }

        // 6. Certifications
        pushDoc({
            id: 'certs-all',
            section: 'Certifications',
            anchor: '#certifications',
            entity: 'certifications',
            title: `All ${certs.length} Certifications`,
            keywords: certs.map(ct => `${ct.title} ${ct.issuer} ${(ct.tags || []).join(' ')}`).join(' '),
            text: certs.map(ct => `${ct.title} (${ct.issuer})`).join('; '),
            raw: certs,
        });
        for (let i = 0; i < certs.length; i++) {
            const ct = certs[i];
            pushDoc({
                id: `cert-${i}`,
                section: 'Certifications',
                anchor: '#certifications',
                entity: 'certifications',
                title: `${ct.title} — ${ct.issuer}`,
                keywords: `${ct.title} ${ct.issuer} ${ct.type} ${(ct.tags || []).join(' ')} ${(ct.meta || []).map(m => m.value).join(' ')}`,
                text: `${ct.title}, issued by ${ct.issuer} (${ct.type}). Focus: ${(ct.tags || []).join(', ')}.`,
                raw: ct,
            });
        }

        // 7. Achievements / Impact metrics
        for (let i = 0; i < achievements.length; i++) {
            const a = achievements[i];
            pushDoc({
                id: `ach-${i}`,
                section: 'Highlights',
                anchor: '#achievements',
                entity: 'metrics',
                title: a.title,
                date: a.date || '',
                keywords: `${a.label} ${a.title} ${a.org} metrics impact results`,
                text: `${a.label}: ${a.title} — ${a.org} (${a.date || ''}). ${a.text || ''}`,
                raw: a,
            });
        }

        // 8. Skills by category (from DOM if provided, else rich defaults)
        const skillsByCategory = (domSkills && Object.keys(domSkills).length) ? domSkills : {
            'Generative AI & LLMs': [
                'Large Language Models (LLMs)', 'Generative AI', 'Retrieval-Augmented Generation (RAG)',
                'AI Agents', 'Agentic Workflows', 'LangChain', 'LlamaIndex', 'LangGraph',
                'OpenAI GPT-4 API', 'AWS Bedrock', 'Llama 3', 'Fine-Tuning', 'Prompt Engineering',
                'Embeddings', 'Semantic Search', 'Hybrid Search', 'Hallucination Control',
                'Multimodal AI (CLIP)', 'RAGAS', 'LangSmith'
            ],
            'Programming Languages': ['TypeScript', 'JavaScript (ES6+)', 'Python', 'HTML5', 'CSS3'],
            'Frontend Development': [
                'React.js', 'Next.js 15 (App Router, Server Actions)', 'Tailwind CSS',
                'Micro Frontends', 'Responsive Web Design', 'Component-Driven Architecture',
                'D3.js', 'Data Visualization'
            ],
            'Backend & API Development': [
                'Python', 'FastAPI', 'Node.js', 'REST APIs', 'GraphQL (Apollo)',
                'Microservices', 'Serverless (AWS Lambda)', 'Streaming APIs'
            ],
            'Vector Databases & Search': [
                'Pinecone', 'Milvus', 'Vector Search', 'Elasticsearch',
                'Faceted Search', 'Document Chunking', 'Redis (Semantic Caching)'
            ],
            'Cloud, DevOps & Tools': [
                'AWS (Bedrock, Lambda)', 'Docker', 'Jenkins', 'GitHub Actions',
                'CI/CD', 'Vercel', 'Vercel AI SDK', 'Git', 'Jest', 'Figma', 'Agile/Scrum'
            ],
        };

        for (const [cat, items] of Object.entries(skillsByCategory)) {
            pushDoc({
                id: `skills-${normalize(cat).replace(/\s+/g, '-')}`,
                section: 'Skills',
                anchor: '#skills',
                entity: 'skills',
                title: `Skills: ${cat}`,
                keywords: `${cat} ${items.join(' ')}`,
                text: `${cat}: ${items.join(', ')}.`,
                raw: { category: cat, items },
            });
        }

        // Precompute IDF & average doc length for BM25-lite
        const N = docs.length || 1;
        const avgdl = docs.reduce((s, d) => s + d.len, 0) / N;
        const df = {};
        for (const d of docs) {
            for (const tok of Object.keys(d.tf)) {
                df[tok] = (df[tok] || 0) + 1;
            }
        }
        const idf = {};
        for (const [tok, count] of Object.entries(df)) {
            idf[tok] = Math.log(1 + (N - count + 0.5) / (count + 0.5));
        }

        return {
            docs,
            idf,
            avgdl,
            profile,
            experience,
            projects,
            certs,
            achievements,
            skillsByCategory,
            totalSkills: Object.values(skillsByCategory).reduce((s, arr) => s + arr.length, 0),
        };
    }

    function retrieve(kb, query, contextEntity) {
        const { baseTokens, expanded, activeGroups, rawNorm } = expandQuery(query);
        const k1 = 1.4;
        const b = 0.65;
        const isFollowUp = /\b(it|its|there|that|this|those|them|more details|elaborate|tell me more|what else|what about it)\b/.test(rawNorm);

        const scored = kb.docs.map(doc => {
            let score = 0;

            // BM25 lexical matching on expanded query terms
            for (const tok of expanded) {
                const freq = doc.tf[tok] || 0;
                if (freq > 0) {
                    const weight = baseTokens.includes(tok) ? 1.35 : 0.72;
                    const idfVal = kb.idf[tok] || 1.2;
                    const bm25 = idfVal * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (doc.len / kb.avgdl))));
                    score += bm25 * weight;
                }
            }

            // Title & exact phrase boost
            if (rawNorm.length >= 3 && doc.normTitle.includes(rawNorm)) score += 6.0;
            for (const tok of baseTokens) {
                if (tok.length >= 2 && doc.normTitle.includes(tok)) score += 1.6;
            }

            // Exact bigram boost
            for (let i = 0; i < baseTokens.length - 1; i++) {
                const bg = `${baseTokens[i]} ${baseTokens[i + 1]}`;
                if (doc.normText.includes(bg)) score += 2.2;
            }

            // Active domain synonym group alignment boost
            for (const g of activeGroups) {
                if (doc.entity === g || doc.normText.includes(g)) score += 1.25;
            }

            // Short follow-up context carryover
            if (isFollowUp && contextEntity && doc.entity === contextEntity) {
                score += 2.8;
            }

            return { doc, score: Number(score.toFixed(2)) };
        });

        scored.sort((a, b) => b.score - a.score);
        return {
            results: scored.filter(s => s.score > 0.6).slice(0, 5),
            baseTokens,
            activeGroups,
            rawNorm,
            isFollowUp,
        };
    }

    function detectIntent(rawNorm, activeGroups) {
        if (/^(hi|hello|hey|yo|hii+|good\s*(morning|afternoon|evening)|namaste|sup)\b/.test(rawNorm)) return 'greeting';
        if (/\b(thanks|thank you|thx|awesome|great|cool|nice|bye|goodbye)\b/.test(rawNorm) && rawNorm.split(' ').length <= 5) return 'thanks';
        if (/\b(salary|ctc|compensation|expected pay|notice period|relocate|visa|sponsorship|current package|age|married|marital|address|dob|birthday)\b/.test(rawNorm)) return 'private_out_of_scope';
        if (/\b(vs|versus|compare|difference between|comparison)\b/.test(rawNorm)) return 'compare';
        // Check specific entities & projects BEFORE generic "tell me about" / "summary"
        if (/\b(code sentry|code review|llama 3|fine-tun)/.test(rawNorm)) return 'codesentry';
        if (/\b(smartstore|smart store)\b/.test(rawNorm)) return 'hp_smartstore';
        if (/\b(dq|governance|workbench|triage|mttt|ragas|langsmith|guardrails|hitl)\b/.test(rawNorm)) return 'hp_dq';
        if (/\b(caterpillar|cat|onward|troubleshooting|500|line-item|bulk order)\b/.test(rawNorm)) return 'caterpillar';
        if (/\b(tcs|bed bath|beyond|bbb|clip|furniture|workshops?)\b/.test(rawNorm)) return 'tcs';
        if (/\b(infoscan|productivity dashboard|d3\.js|d3)\b/.test(rawNorm)) return 'infoscan';
        if (/\b(hp|tenarai)\b/.test(rawNorm)) return 'hp';
        if (/\b(certs?|certificates?|certifications?|certified|credentials?|badges?|aip-c01|mla-c01)\b/.test(rawNorm)) return 'certifications';
        if (/\b(degrees?|education|college|university|jntu|anantapur|graduated|study|qualification|coursework)\b/.test(rawNorm)) return 'education';
        if (/\b(contact|email|mail|phone|mobile|call|whatsapp|linkedin|github|leetcode|resume|cv|download|reach out|hire|location|where is he|where does he live|based in|city)\b/.test(rawNorm)) return 'contact';
        if (/\b(how many years|total experience|years of experience|career|timeline|work history|companies|roles|jobs)\b/.test(rawNorm)) return 'experience_overview';
        if (/\b(metrics?|impact|numbers|kpi|results|achievements?|highlights?|accuracy|ttft|cost|latency)\b/.test(rawNorm)) return 'metrics';
        if (/\b(who is|about surya|tell me about surya|tell me about him|introduce|summary|overview|profile|pitch|bio)\b/.test(rawNorm)) return 'summary';
        if (/\b(experience)\b/.test(rawNorm) && !/\b(bedrock|aws|langchain|langgraph|llamaindex|pinecone|milvus|elasticsearch|docker|jenkins|react|next|fastapi|python|typescript|graphql|openai|gpt|rag|clip|d3|jest)\b/.test(rawNorm)) return 'experience_overview';
        if (/\b(projects?|built|build|portfolio)\b/.test(rawNorm)) return 'projects';
        if (/\b(skills?|stack|tech stack|technologies|tools|proficient)\b/.test(rawNorm)) return 'skills';
        if (activeGroups.includes('rag') || activeGroups.includes('agent') || activeGroups.includes('genai') || activeGroups.includes('llmops')) return 'genai_deep_dive';
        return 'rag_general';
    }

    function createAgent(content, domSkills) {
        const kb = buildKnowledgeBase(content, domSkills);
        const state = {
            lastEntity: null,
            lastIntent: null,
            turns: 0,
        };

        const src = (section, anchor, label) => ({ section, anchor, label: label || section });

        function ask(rawQuery) {
            const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
            const query = String(rawQuery || '').trim().slice(0, 400);
            if (!query) {
                return {
                    answer: "Ask me anything about Surya's experience, GenAI/RAG architecture, projects, skills, certifications, or contact details.",
                    sources: [],
                    followUps: ['Summarize his experience', 'What is his GenAI & RAG stack?', 'Tell me about HP DQ Governance'],
                    trace: { intent: 'empty', retrieved: [], latencyMs: 0 },
                };
            }

            const { results, baseTokens, activeGroups, rawNorm } = retrieve(kb, query, state.lastEntity);
            let intent = detectIntent(rawNorm, activeGroups);

            // Handle short follow-ups after a specific entity
            if (intent === 'metrics' && state.lastEntity === 'hp') intent = 'hp_metrics';
            if (intent === 'rag_general' && baseTokens.length === 0) intent = 'fallback';

            let answer = '';
            let sources = [];
            let followUps = [];
            let nextEntity = state.lastEntity;

            const c = kb.profile.contact || {};

            switch (intent) {
                case 'greeting':
                    answer = `Hi! I'm **Surya's Local AI Agent**, powered by a browser-native Hybrid RAG index over his resume (${kb.docs.length} chunks, ${kb.totalSkills} skills).\n\nI can answer questions about his **5.2+ years of experience** across **HP, Caterpillar, and Bed Bath & Beyond**, his **GenAI/Agentic AI stack**, **production metrics**, **7 certifications**, and how to reach him.`;
                    sources = [src('About', '#about'), src('Skills', '#skills')];
                    followUps = ['Summarize his experience', 'HP DQ Governance Workbench', 'What is his GenAI & RAG stack?', 'Show his 7 certifications'];
                    break;

                case 'thanks':
                    answer = `Happy to help! If you'd like to discuss opportunities with Surya directly, you can reach him at **${c.email || 'suryavaraprasad.dev@gmail.com'}** or **${c.phoneDisplay || '+91 70132 73710'}**.`;
                    sources = [src('Contact', '#contact')];
                    followUps = ['Download/view resume', 'What are his key metrics?'];
                    break;

                case 'private_out_of_scope':
                    answer = `That detail (such as compensation, notice period, relocation, or personal info) isn't listed in Surya's public resume—so I won't guess it.\n\nPlease reach out directly to discuss:\n- **Email:** ${c.email || 'suryavaraprasad.dev@gmail.com'}\n- **Phone / WhatsApp:** ${c.phoneDisplay || '+91 70132 73710'}\n- **Location:** ${kb.profile.location || 'Bengaluru, India'}`;
                    sources = [src('Contact', '#contact')];
                    followUps = ['Summarize his experience', 'Show his certifications', 'What projects has he built?'];
                    break;

                case 'summary':
                    nextEntity = 'profile';
                    answer = `**Surya Vara Prasad N** is a **Full-Stack AI Engineer** based in **Bengaluru, India** with **5.2 years of experience** delivering Generative AI apps, enterprise RAG systems, AI agents, and high-scale web platforms.\n\n**Career Progression:**\n- **Frontend & Retail Scale** → TCS / Bed Bath & Beyond (React.js, Elasticsearch, CLIP prototype)\n- **Full-Stack & GenAI Services** → Onward / Caterpillar (FastAPI, RAG KB, bulk-order commerce)\n- **AI Architecture & Agentic Governance** → TenarAI / HP Inc (Next.js 15, LangGraph, Pinecone, AWS Bedrock, LLMOps)\n\nCore focus: **accuracy, sub-200 ms streaming latency, hallucination control, and polished UX**.`;
                    sources = [src('About', '#about'), src('Experience', '#experience')];
                    followUps = ['What did he build at HP?', 'What is his GenAI & RAG stack?', 'What are his top metrics?'];
                    break;

                case 'contact':
                    nextEntity = 'contact';
                    answer = `Here's how to reach **Surya Vara Prasad N**:\n- **Email:** ${c.email || 'suryavaraprasad.dev@gmail.com'}\n- **Phone / WhatsApp:** ${c.phoneDisplay || '+91 70132 73710'}\n- **Location:** ${kb.profile.location || 'Bengaluru, India'} (IST, UTC+5:30)\n- **LinkedIn:** https://www.linkedin.com/in/surya-nesanuru/\n- **GitHub:** https://github.com/SuryaNesanuru\n- **LeetCode:** https://leetcode.com/u/SuryaNesanuru/\n- **Resume:** Available via **View / Save Resume** (resume.html).`;
                    sources = [src('Contact', '#contact'), src('Resume', 'resume.html')];
                    followUps = ['Summarize his experience', 'Show his certifications', 'What roles is he a fit for?'];
                    break;

                case 'education':
                    nextEntity = 'education';
                    answer = `**Education & Foundations:**\n- **Degree:** B.Tech in CE — **Jawaharlal Nehru Technological University (JNTU), Anantapur**\n- **Self-Taught Advanced Coursework:** Computer Science, Data Structures & Algorithms, and Deep Learning\n- Backed by **${kb.certs.length} industry certifications** from AWS, IBM, Anthropic, DeepLearning.AI, Hugging Face, and Meta.`;
                    sources = [src('About', '#about'), src('Certifications', '#certifications')];
                    followUps = ['Show all 7 certifications', 'Summarize his work experience'];
                    break;

                case 'certifications':
                    nextEntity = 'certifications';
                    answer = `Surya holds **${kb.certs.length} certifications** spanning GenAI, Agentic AI, ML, NLP, AWS, and Frontend Engineering:\n` +
                        kb.certs.map(ct => `- **${ct.title}** — ${ct.issuer}`).join('\n');
                    sources = [src('Certifications', '#certifications')];
                    followUps = ['Does he have AWS Bedrock experience?', 'Summarize his experience', 'What is his GenAI & RAG stack?'];
                    break;

                case 'experience_overview':
                    nextEntity = 'experience';
                    answer = `Surya has **5.2 years of experience** across **${kb.experience.length} roles**:\n` +
                        kb.experience.map(e => `- **${e.company}** (${e.yearLabel}) — ${e.role}`).join('\n') +
                        `\n\nWant a deep dive into any specific role or project?`;
                    sources = [src('Experience', '#experience')];
                    followUps = ['Tell me about HP Inc', 'Tell me about Caterpillar', 'Tell me about TCS / Bed Bath & Beyond', 'What about Code Sentry?'];
                    break;

                case 'hp':
                    nextEntity = 'hp';
                    answer = `At **TenarAI (Client: HP Inc, Jun 2025 – Present)**, Surya works as a **Consultant (Full-Stack AI Engineer)** leading two production AI platforms:\n\n1. **HP SmartStore – AI Experience Layer:** Next.js 15 + FastAPI + Pinecone hybrid search + LangChain RAG over **5,000+ technical manuals (~95% accuracy)** + AWS Bedrock inference + Vercel AI SDK streaming (**<200 ms TTFT**).\n2. **HP DQ Governance Workbench:** Production Hybrid RAG (Pinecone + BM25 + cross-encoder reranking), stateful **LangGraph multi-agent RCA (~45% lower MTTT)**, automated daily reports with HITL (GPT-4o & Bedrock), **RAGAS CI evals**, **LangSmith**, **Bedrock Guardrails**, and **Redis semantic caching (~35% faster, ~30% cheaper)**.`;
                    sources = [src('Experience', '#experience'), src('Projects', '#projects')];
                    followUps = ['Compare HP SmartStore vs DQ Workbench', 'What LLMOps & guardrails did he use?', 'Tell me about Caterpillar'];
                    break;

                case 'hp_smartstore':
                    nextEntity = 'hp';
                    answer = `**HP SmartStore – AI Experience Layer** (HP Inc, Jun 2025 – Present):\n- Led architecture using **Next.js 15 (App Router, Server Actions)**, **TypeScript**, and **Python (FastAPI)**.\n- Implemented **hybrid vector search** (Pinecone + OpenAI embeddings) combining semantic & keyword relevance.\n- Built a **LangChain RAG product agent** over **5,000+ technical manuals at ~95% accuracy**.\n- Integrated **Amazon Bedrock** for real-time LLM inference via Python REST APIs.\n- Optimized streaming via Server Actions & **Vercel AI SDK**, cutting **TTFT below 200 ms**.\n- Built reusable React.js / Tailwind CSS chat & search UI integrated via **GraphQL (Apollo)** and REST.`;
                    sources = [src('Projects', '#projects'), src('Experience', '#experience')];
                    followUps = ['Tell me about HP DQ Governance Workbench', 'Compare HP SmartStore vs DQ Workbench', 'What are his key metrics?'];
                    break;

                case 'hp_dq':
                    nextEntity = 'hp';
                    answer = `**HP DQ Governance Workbench** (Production AI & Agentic Governance Platform):\n- **Hybrid RAG Copilot:** Pinecone dense vectors + **BM25 lexical search** + **cross-encoder reranking** with inline source citations over rulebooks, lineage docs, SLA policies, and post-mortems.\n- **Multi-Agent Incident Triage & RCA:** Stateful **LangGraph** + FastAPI workflows with structured tool-calling across DQ APIs, SQL telemetry logs, and incidents — cutting **MTTT by ~45%**.\n- **Automated Daily Platform Reporting (HITL):** Amazon Bedrock + OpenAI **GPT-4o** with schema-enforced structured outputs and human-in-the-loop approval.\n- **Production LLMOps & Security:** **RAGAS** CI evaluation, **LangSmith** trace observability, **Amazon Bedrock Guardrails** (PII masking, prompt-injection defense), and **RBAC** metadata filtering.\n- **Optimization:** **Redis semantic caching**, dynamic model routing + fallback, Dockerized FastAPI ingestion via GitHub Actions — cutting **latency ~35%** and **inference costs ~30%**.`;
                    sources = [src('Projects', '#projects'), src('Experience', '#experience')];
                    followUps = ['Tell me about HP SmartStore', 'Compare HP SmartStore vs DQ Workbench', 'What about Code Sentry?'];
                    break;

                case 'hp_metrics':
                    nextEntity = 'hp';
                    answer = `**Key Production Metrics at HP Inc:**\n- **~95% RAG accuracy** across **5,000+ technical manuals** (HP SmartStore)\n- **<200 ms TTFT** via Next.js Server Actions & Vercel AI SDK streaming\n- **~45% reduction in MTTT** (mean time to triage) with LangGraph multi-agent RCA\n- **~35% lower LLM latency** & **~30% lower inference costs** via Redis semantic caching & dynamic model routing`;
                    sources = [src('Highlights', '#achievements'), src('Experience', '#experience')];
                    followUps = ['What metrics did he hit at Caterpillar?', 'How did he handle hallucination control?'];
                    break;

                case 'caterpillar':
                    nextEntity = 'caterpillar';
                    answer = `At **Onward Technologies (Client: Caterpillar, Aug 2024)**, Surya served as **Software Engineer (Full-Stack)** on the **GenAI Knowledge Base & Commerce Platform**:\n- Built **Python (FastAPI)** backend services & REST APIs with validation, error handling, and logging.\n- Built a **LangChain + OpenAI RAG knowledge base** over machinery troubleshooting docs, cutting **support resolution time by 40%**.\n- Implemented **citation-based hallucination control**, grounding every answer in retrieved source docs.\n- Engineered high-scale commerce modules for **500+ line-item orders** (Python validation + React.js/TypeScript bulk-order UI).\n- Improved **cart latency by 1.5 seconds** and deployed via **Docker**, **AWS Lambda**, and **Jenkins CI/CD**.`;
                    sources = [src('Experience', '#experience'), src('Projects', '#projects')];
                    followUps = ['Tell me about TCS / Bed Bath & Beyond', 'Tell me about HP Inc', 'What is his backend stack?'];
                    break;

                case 'tcs':
                    nextEntity = 'tcs';
                    answer = `At **Tata Consultancy Services (TCS) · Client: Bed Bath & Beyond (Jan 2022 – Aug 2024)**, Surya worked as a **Software Developer**:\n- Built responsive cross-device eCommerce UI in **React.js, JavaScript (ES6+), HTML5, and CSS3** from **Figma** designs.\n- Delivered scalable checkout and quick-order flows across desktop, tablet, and mobile.\n- Integrated **Elasticsearch** product search with advanced faceted filtering and sorting.\n- Improved rendering speed via **memoization and lazy loading**.\n- Prototyped **multimodal visual search using CLIP models** for image-based furniture discovery.\n- Ran **React best-practice workshops**, introduced AI coding tools, wrote **Jest** unit tests, and delivered in **Agile/Scrum**.`;
                    sources = [src('Experience', '#experience'), src('Projects', '#projects')];
                    followUps = ['Tell me about Caterpillar', 'Tell me about Advanced Infoscan', 'What are his frontend skills?'];
                    break;

                case 'infoscan':
                    nextEntity = 'infoscan';
                    answer = `At **Advanced Infoscan Pvt Ltd (Jun 2021 – Dec 2021)**, Surya worked as a **Software Developer Intern**:\n- Built an **employee productivity analytics dashboard** using **React.js** and **D3.js**, backed by **Python** services.`;
                    sources = [src('Experience', '#experience'), src('Projects', '#projects')];
                    followUps = ['Summarize all 4 roles', 'What are his frontend skills?'];
                    break;

                case 'codesentry':
                    nextEntity = 'codesentry';
                    answer = `**Code Sentry – Automated Code Review Agent:**\n- Autonomous **CI/CD AI agent** that reviews GitHub pull requests for **React performance issues and security flaws**.\n- **Fine-tuned Llama 3** specifically for code review and integrated into **GitHub Actions** pipelines to run automatically on every PR.\n- Stack: **Llama 3 (Fine-Tuned), Python, GitHub Actions, AI Agents**.`;
                    sources = [src('Projects', '#projects')];
                    followUps = ['What other AI agent work has he done?', 'What are his certifications?'];
                    break;

                case 'compare':
                    if (/smartstore|store/.test(rawNorm) && /dq|governance|workbench/.test(rawNorm)) {
                        nextEntity = 'hp';
                        answer = `**HP SmartStore vs. HP DQ Governance Workbench:**\n\n- **HP SmartStore (Customer-Facing eCommerce AI):** Natural-language product discovery & support over **5,000+ manuals (~95% accuracy)** using Next.js 15, Pinecone hybrid search, LangChain, AWS Bedrock, GraphQL (Apollo), and Vercel AI SDK (**<200 ms TTFT**).\n- **HP DQ Governance Workbench (Internal Enterprise AI Platform):** Data-quality monitoring & automated RCA using **Hybrid RAG (Pinecone + BM25 + cross-encoder reranking)**, stateful **LangGraph multi-agent workflows (~45% lower MTTT)**, **GPT-4o / Bedrock HITL reporting**, **RAGAS**, **LangSmith**, **Bedrock Guardrails**, and **Redis semantic caching (~35% faster, ~30% cheaper)**.`;
                        sources = [src('Projects', '#projects'), src('Experience', '#experience')];
                        followUps = ['Tell me about Caterpillar', 'What is his GenAI & RAG stack?'];
                    } else if (/pinecone|milvus/.test(rawNorm)) {
                        answer = `Surya lists both **Pinecone** and **Milvus** under Vector Databases & Search:\n- **Pinecone** is explicitly used in production at **HP Inc** (both HP SmartStore hybrid search and HP DQ Governance Workbench dense vectors + BM25 + cross-encoder reranking).\n- **Milvus** is part of his core vector database expertise for enterprise vector search & document chunking.`;
                        sources = [src('Skills', '#skills'), src('Experience', '#experience')];
                        followUps = ['How does he prevent hallucinations?', 'What is his GenAI & RAG stack?'];
                    } else {
                        // Fall through to synthesized top matches
                        answer = synthesizeFromResults(results, query, kb);
                        sources = uniqueSources(results);
                        followUps = suggestFollowUps(activeGroups, nextEntity);
                    }
                    break;

                case 'metrics':
                    nextEntity = 'metrics';
                    answer = `**Quantified Impact Across Surya's Career:**\n- **~95% accuracy** — LangChain RAG product agent over 5,000+ HP manuals\n- **<200 ms TTFT** — Streaming LLM UI (Next.js Server Actions + Vercel AI SDK)\n- **~45% lower MTTT** — Stateful LangGraph multi-agent incident triage & RCA at HP\n- **~35% lower latency & ~30% lower cost** — Redis semantic caching & dynamic model routing\n- **40% faster support resolution** — Caterpillar RAG troubleshooting knowledge base\n- **1.5 s faster cart latency** — Optimization for 500+ line-item bulk orders at Caterpillar`;
                    sources = [src('Highlights', '#achievements'), src('Experience', '#experience')];
                    followUps = ['How did he prevent hallucinations?', 'Tell me about HP DQ Governance Workbench'];
                    break;

                case 'projects':
                    nextEntity = 'projects';
                    answer = `**Featured Projects (${kb.projects.length}):**\n` +
                        kb.projects.map(p => `- **${p.title}** (${p.badge}) — ${(p.tags || []).slice(0, 4).join(', ')}`).join('\n') +
                        `\n\nAsk about any project for architecture details and metrics!`;
                    sources = [src('Projects', '#projects')];
                    followUps = ['HP DQ Governance Workbench', 'HP SmartStore AI layer', 'Code Sentry AI agent', 'Caterpillar GenAI KB'];
                    break;

                case 'skills': {
                    nextEntity = 'skills';
                    const requestedCat = findMatchingSkillCategory(rawNorm, kb.skillsByCategory);
                    if (requestedCat) {
                        answer = `**${requestedCat}:**\n${kb.skillsByCategory[requestedCat].map(s => `\`${s}\``).join(' · ')}`;
                        sources = [src('Skills', '#skills')];
                    } else {
                        answer = `Surya brings **${kb.totalSkills} skills** across 6 domains:\n` +
                            Object.entries(kb.skillsByCategory).map(([cat, items]) =>
                                `- **${cat}:** ${items.slice(0, 8).join(', ')}${items.length > 8 ? ` (+${items.length - 8} more)` : ''}`
                            ).join('\n');
                        sources = [src('Skills', '#skills')];
                    }
                    followUps = ['Show Generative AI & LLM skills', 'Show Backend & API skills', 'Show Vector DB & Cloud skills'];
                    break;
                }

                case 'genai_deep_dive':
                    nextEntity = 'skills';
                    answer = `**Surya's Generative AI, RAG & Agentic AI Expertise:**\n- **Frameworks & Models:** LangChain, LlamaIndex, **LangGraph**, OpenAI GPT-4 / GPT-4o, **AWS Bedrock**, **Llama 3 (Fine-Tuned)**, Multimodal AI (**CLIP**).\n- **RAG Architecture:** Ingestion, document chunking, embeddings, **hybrid search** (Pinecone dense vectors + **BM25** lexical search), **cross-encoder reranking**, **citation-based hallucination control**, and **RBAC metadata filtering**.\n- **Agentic Workflows:** Stateful multi-agent RCA with structured tool-calling, **HITL** approval flows, and **Code Sentry** (autonomous PR review agent).\n- **LLMOps & Guardrails:** **RAGAS** automated CI evals, **LangSmith** observability, **Bedrock Guardrails** (PII masking & prompt-injection defense), **Redis semantic caching**, dynamic model routing & fallback.`;
                    sources = [src('Skills', '#skills'), src('Experience', '#experience'), src('Projects', '#projects')];
                    followUps = ['Tell me about HP DQ Governance Workbench', 'What is his frontend & backend stack?', 'Show his certifications'];
                    break;

                case 'fallback':
                    answer = `I didn't find anything matching that in Surya's resume. I'm grounded strictly in his portfolio so I never guess facts.\n\nTry asking about his **HP / Caterpillar / TCS experience**, **RAG & LangGraph architecture**, **58 technical skills**, **7 certifications**, or **contact details**.`;
                    sources = [src('About', '#about'), src('Contact', '#contact')];
                    followUps = ['Summarize his experience', 'What is his GenAI & RAG stack?', 'Show his 7 certifications', 'How to contact Surya?'];
                    break;

                default: {
                    if (!results.length || results[0].score < 1.8) {
                        answer = `I couldn't find verified information about **"${query}"** in Surya's resume—so I won't hallucinate an answer.\n\nYou can ask me about his **work at HP, Caterpillar, or TCS**, **GenAI / RAG / LangGraph skills**, **Code Sentry**, **metrics**, **certifications**, or reach him at **${c.email || 'suryavaraprasad.dev@gmail.com'}**.`;
                        sources = [src('Contact', '#contact')];
                        followUps = ['Summarize his experience', 'What is his GenAI & RAG stack?', 'Show his certifications'];
                    } else {
                        answer = synthesizeFromResults(results, query, kb);
                        sources = uniqueSources(results);
                        nextEntity = results[0].doc.entity;
                        followUps = suggestFollowUps(activeGroups, nextEntity);
                    }
                    break;
                }
            }

            state.lastEntity = nextEntity;
            state.lastIntent = intent;
            state.turns += 1;

            const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
            return {
                answer,
                sources,
                followUps: followUps.slice(0, 4),
                trace: {
                    intent,
                    retrieved: results.slice(0, 3).map(r => ({
                        title: r.doc.title,
                        section: r.doc.section,
                        score: r.score,
                    })),
                    latencyMs: Math.max(1, Math.round(t1 - t0)),
                    chunksIndexed: kb.docs.length,
                },
            };
        }

        function reset() {
            state.lastEntity = null;
            state.lastIntent = null;
            state.turns = 0;
        }

        return { ask, reset, kb };
    }

    function findMatchingSkillCategory(rawNorm, skillsByCategory) {
        if (/gen\s*ai|generative|llm|rag|agent/.test(rawNorm)) return 'Generative AI & LLMs';
        if (/language|programming|typescript|javascript|html|css/.test(rawNorm)) return 'Programming Languages';
        if (/front\s*end|frontend|ui|tailwind|next|react|d3/.test(rawNorm)) return 'Frontend Development';
        if (/back\s*end|backend|api|graphql|fastapi|node|microservice|serverless/.test(rawNorm)) return 'Backend & API Development';
        if (/vector|database|db|pinecone|milvus|elastic|search|chunk/.test(rawNorm)) return 'Vector Databases & Search';
        if (/cloud|devops|aws|docker|jenkins|github action|ci\/cd|vercel|jest|figma|agile|tool/.test(rawNorm)) return 'Cloud, DevOps & Tools';
        for (const cat of Object.keys(skillsByCategory)) {
            if (rawNorm.includes(normalize(cat))) return cat;
        }
        return null;
    }

    function synthesizeFromResults(results) {
        if (!results.length) return "I couldn't find a direct match in Surya's resume.";
        const top = results.slice(0, 2);
        const lines = top.map(r => {
            const snippet = r.doc.text.length > 360 ? `${r.doc.text.slice(0, 357).trim()}…` : r.doc.text;
            return `**${r.doc.title}** *(${r.doc.section})*\n${snippet}`;
        });
        return lines.join('\n\n');
    }

    function uniqueSources(results) {
        const seen = new Set();
        const out = [];
        for (const r of results.slice(0, 3)) {
            const key = `${r.doc.section}:${r.doc.anchor}`;
            if (!seen.has(key)) {
                seen.add(key);
                out.push({ section: r.doc.section, anchor: r.doc.anchor, label: r.doc.section });
            }
        }
        return out;
    }

    function suggestFollowUps(activeGroups, entity) {
        if (entity === 'hp' || activeGroups.includes('hp')) {
            return ['Compare HP SmartStore vs DQ Workbench', 'What are his key metrics?', 'Tell me about Caterpillar'];
        }
        if (entity === 'caterpillar') {
            return ['Tell me about HP Inc', 'Tell me about TCS / Bed Bath & Beyond', 'Show his certifications'];
        }
        if (entity === 'tcs') {
            return ['Tell me about Caterpillar', 'What is his GenAI & RAG stack?', 'How to contact Surya?'];
        }
        return ['Summarize his experience', 'What is his GenAI & RAG stack?', 'Show his 7 certifications', 'How to contact Surya?'];
    }

    return { createAgent, buildKnowledgeBase, normalize, tokenize };
});
