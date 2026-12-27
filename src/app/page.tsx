import Link from "next/link";
import {
  ArrowRight,
  ArrowDown,
  PanelsTopLeft,
  Columns3,
  Users,
  MessagesSquare,
  ListChecks,
  SlidersHorizontal,
  History,
} from "lucide-react";
import { Brand, TaskSummary, Avatar } from "./ui";

const people = ["Maya Patel", "Eli Ross", "Sasha Kim", "Jo Rivera"];
const sample = [
  {
    name: "Backlog",
    color: "#8996a8",
    cards: [
      {
        title: "Review customer feedback",
        label: "Research",
        priority: "LOW",
        day: 18,
        who: 1,
      },
      {
        title: "Plan the launch email",
        label: "Marketing",
        priority: "MEDIUM",
        day: 21,
        who: 0,
      },
    ],
  },
  {
    name: "To do",
    color: "#6366f1",
    cards: [
      {
        title: "Update the pricing page",
        label: "Design",
        priority: "HIGH",
        day: 14,
        who: 2,
      },
      {
        title: "Write onboarding copy",
        label: "Content",
        priority: "LOW",
        day: 16,
        who: 3,
      },
    ],
  },
  {
    name: "In progress",
    color: "#d69836",
    cards: [
      {
        title: "Build the navigation menu",
        label: "Frontend",
        priority: "HIGH",
        day: 12,
        who: 0,
      },
      {
        title: "Test mobile layouts",
        label: "Testing",
        priority: "MEDIUM",
        day: 13,
        who: 1,
      },
    ],
  },
  {
    name: "Done",
    color: "#27a27a",
    cards: [
      {
        title: "Map the sign-up flow",
        label: "Design",
        priority: "MEDIUM",
        day: 8,
        who: 3,
      },
      {
        title: "Publish brand guidelines",
        label: "Content",
        priority: "LOW",
        day: 10,
        who: 2,
      },
    ],
  },
];

function Preview() {
  return (
    <figure id="preview" className="preview" aria-label="Sample project board">
      <figcaption>
        <span className="symbol">
          <PanelsTopLeft size={21} />
        </span>
        <h2>Website redesign</h2>
        <span className="preview-label">Sample board</span>
        <span className="avatar-stack">
          {people.map((name) => (
            <Avatar key={name} name={name} />
          ))}
        </span>
      </figcaption>
      <div className="preview-grid">
        {sample.map((column) => (
          <section key={column.name} className="lane">
            <div className="lane-heading">
              <i style={{ background: column.color }} />
              <h3>{column.name}</h3>
              <span className="count">{column.cards.length}</span>
            </div>
            {column.cards.map((card) => (
              <div className="task-card" key={card.title}>
                <div className="summary">
                  <TaskSummary
                    task={{
                      title: card.title,
                      priority: card.priority,
                      labels: [card.label],
                      assignee: { name: people[card.who] },
                      dueDate: "2026-06-" + String(card.day).padStart(2, "0"),
                    }}
                  />
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </figure>
  );
}

const features = [
  {
    icon: Columns3,
    title: "Project boards",
    text: "Move tasks between columns as work progresses.",
  },
  {
    icon: Users,
    title: "Team workspaces",
    text: "Invite people and choose who can manage the workspace.",
  },
  {
    icon: ListChecks,
    title: "Task details",
    text: "Give each task an owner, a due date and a priority.",
  },
  {
    icon: SlidersHorizontal,
    title: "Quick filters",
    text: "Narrow the board by title, label, priority or assignee.",
  },
  {
    icon: MessagesSquare,
    title: "Comments",
    text: "Keep questions and decisions on the card they belong to.",
  },
  {
    icon: History,
    title: "Recent activity",
    text: "See who added a task, moved a card or left a comment.",
  },
];

export default function Home() {
  return (
    <div className="landing">
      <header>
        <div className="wrap">
          <Brand />
          <nav aria-label="Learn about DevScale">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
          </nav>
          <div className="actions">
            <Link className="btn quiet" href="/login">
              Sign in
            </Link>
            <Link className="btn primary" href="/register">
              Get started <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <h1>
            Team projects, <span>in focus.</span>
          </h1>
          <p>
            Plan projects, assign tasks and follow progress together
            <br className="hidden sm:block" /> on a board everyone can read.
          </p>
          <div className="actions">
            <Link href="/register" className="btn primary">
              Create a workspace <ArrowRight size={17} />
            </Link>
            <a href="#features" className="btn">
              Explore features <ArrowDown size={16} />
            </a>
          </div>
        </section>
        <Preview />
        <section id="features" className="info-section">
          <h2>From a rough plan to a finished project</h2>
          <div className="info-grid">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <Icon size={22} />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>
        <section id="how-it-works" className="info-section">
          <h2>How it works</h2>
          <ol className="info-grid">
            {[
              "Create your account and choose a workspace name.",
              "Invite teammates and start a project.",
              "Add your first tasks and move them as you go.",
            ].map((text, i) => (
              <li key={text}>
                <strong>0{i + 1}</strong>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <Link href="/register" className="btn primary">
            Get started <ArrowRight size={16} />
          </Link>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <Link href="/login">Sign in</Link>
      </footer>
    </div>
  );
}
