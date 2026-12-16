# SkillForge

**Automated Code Evaluation, AST Structural Plagiarism Detection & Double-Blind Peer Review Platform**  
*Software Engineering Lab — Batch 61[E]*

## Core Capabilities

- **Role-Based Access Control (RBAC)**: Stateless HMAC-SHA256 JWT authentication and `scrypt` password hashing supporting **Student**, **Instructor**, and **Admin** workspaces.
- **Isolated Multi-Language Execution Runner**: Executes **Python 3**, **JavaScript (Node)**, **C (GCC)**, and **C++17 (G++)** submissions against public and hidden test suites with strict 2000ms timeouts and 16KB stream truncation.
- **AST Structural Plagiarism Engine**: Normalizes source code into structural AST token sequences (stripping comments, whitespace, and local variable identifiers) and computes pairwise Jaccard 3-gram similarity, automatically flagging matches exceeding **70%**.
- **Double-Blind Peer Review Routing**: Derangement-based routing strips author metadata and assigns each submission to two peers without self-reviews.
- **Composite Gradebook & CSV Export**: Aggregates functional test scores, AST originality, and OBE-aligned (PO-2, PO-3, PO-10) peer review averages using:
  `G = (w1 * Functional) + (w2 * (100 - PlagiarismIndex)) + (w3 * PeerReviewAvg)`

## Batch 61[E] Team Members

| Member | Student ID | Primary Module Ownership |
| --- | --- | --- |
| Mahfuzur Rahman | 2241081005 | Execution Runner, Backend APIs & Gradebook Aggregation |
| Suchita Biswas | 2241081077 | Workspace UI, Peer Rubric Interface & AST Matrix View |
| Md Rahim Ahmmed | 2241081177 | AST Normalization Pipeline & Jaccard Similarity Engine |
| Sunit Mondol | 2241081161 | RBAC Authentication & Double-Blind Derangement Routing |
| Fahim Isteak | 2241081184 | Integration Testing & GitHub Actions CI/CD Workflows |

## Local Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.


