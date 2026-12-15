(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F25 Primers: optional beginner lessons taken before Era 0 (see GLOSSARY.md "Primer").
  // A Primer never touches the Persistent Stack, Rank or Carry-Over State.
  //
  // Shape:
  //   pages:  lesson pages read before the terminal ({ title, body: [paragraphs] })
  //   tasks:  practice-terminal tasks, done in order. `command` is the answer the Hint types,
  //           `accept` lists other spellings that also count, `real` says whether the command
  //           exists on a real computer (false = game-only, shown as "simulated"),
  //           `output` is what the pretend terminal prints when the task is done.
  //   recap:  oneLine summary + one point per idea
  //   quiz:   multiple-choice checks; `page` is the lesson page to re-read on a wrong answer
  var PRIMERS = [
    {
      id: 'p1-terminal',
      num: 1,
      title: 'The Terminal & Files',
      minutes: 8,
      summary: 'What files, folders and paths are, and how to move around by typing commands instead of clicking.',
      pages: [
        {
          title: 'Files and folders',
          body: [
            'A computer keeps everything in files. A file is like a sheet of paper with something written on it: a letter, a photo, a list of settings, or the code of a program.',
            'Files are kept in folders, which engineers also call directories. A folder is like a drawer. A drawer can hold papers (files) and also smaller boxes (more folders), so folders can sit inside folders as deep as you like.',
            'At the very top there is one big folder that holds everything else. Every other folder hangs below it, like branches on an upside-down tree.'
          ]
        },
        {
          title: 'What a terminal is',
          body: [
            'Most of the time you use a computer by clicking: you open a folder window, double-click a file, and so on. The terminal is a different way to do the same things: by typing.',
            'You type a short instruction, called a command, and press Enter. The computer does it and answers with a few lines of text. Then it waits for your next command.',
            'Engineers love the terminal because commands are fast, exact, and can be written down and repeated. Servers in a data centre usually have no screen or mouse at all, so typing commands is the only way to talk to them.'
          ]
        },
        {
          title: 'Where you are standing, and paths',
          body: [
            'In the terminal you are always standing inside one folder. It is called your current folder (or working directory). Commands act on that folder unless you say otherwise.',
            'A path is the address of a file or folder. For example /home/you/kestrel/README.txt means: start at the top folder, go into home, then into you, then into kestrel, and there is the file README.txt. Each slash / separates one step of the address.',
            'Two special names help you move: .. (two dots) always means "the folder just above me", and . (one dot) means "this folder right here".'
          ]
        },
        {
          title: 'Your first five commands',
          body: [
            'pwd stands for "print working directory": it tells you which folder you are standing in.',
            'ls stands for "list": it shows the files and folders inside your current folder.',
            'cd stands for "change directory": cd kestrel walks into the folder called kestrel, and cd .. walks back up one level.',
            'cat shows what is written inside a file. The name comes from "concatenate" (joining files together), but you can simply remember it as "show me the file".'
          ]
        }
      ],
      tasks: [
        {
          id: 'pwd', goal: 'Find out which folder you are standing in.', command: 'pwd', real: true,
          explain: 'pwd means "print working directory". It prints the path of the folder you are in right now.',
          output: ['/home/you']
        },
        {
          id: 'ls', goal: 'List what is inside this folder.', command: 'ls', real: true,
          explain: 'ls means "list". It shows the names of the files and folders in your current folder.',
          output: ['kestrel/    notes.txt', '(a name ending in / is a folder; the rest are files)']
        },
        {
          id: 'cd-in', goal: 'Walk into the kestrel folder.', command: 'cd kestrel', accept: ['cd kestrel/', 'cd ./kestrel'], real: true,
          explain: 'cd means "change directory". cd kestrel moves you into the folder called kestrel. It prints nothing when it works: silence means success.',
          output: ['(no message means it worked; you are now in /home/you/kestrel)']
        },
        {
          id: 'cat', goal: 'Read the file README.txt.', command: 'cat README.txt', real: true,
          explain: 'cat shows the text written inside a file. Here it opens the project\'s README, a file that explains what a project is.',
          output: ['Kestrel AI - our chat assistant platform.', 'This folder will hold our code, our settings files and our notes.']
        },
        {
          id: 'cd-up', goal: 'Go back up one folder.', command: 'cd ..', accept: ['cd ../'], real: true,
          explain: 'cd .. moves you up to the folder that contains this one. Two dots always mean "the folder above me".',
          output: ['(back in /home/you)']
        }
      ],
      recap: {
        oneLine: 'The terminal is typing instead of clicking: files are papers, folders are drawers, and a path is a file\'s address.',
        points: [
          'A file holds content; a folder (directory) holds files and other folders.',
          'The terminal runs one typed command at a time and answers in text.',
          'You always stand in a current folder; pwd shows it, ls lists it, cd moves you, cat reads a file.',
          'A path like /home/you/kestrel/README.txt is an address; .. means the folder above.'
        ]
      },
      quiz: [
        { q: 'Which command shows the files inside your current folder?', choices: ['pwd', 'ls', 'cat'], answer: 1, page: 3, why: 'ls lists the folder. pwd only tells you where you are, and cat shows the inside of one file.' },
        { q: 'What does cd .. do?', choices: ['Deletes the folder', 'Moves you up to the folder above', 'Shows two hidden files'], answer: 1, page: 2, why: 'Two dots always mean "the folder above me", so cd .. walks up one level.' },
        { q: 'In the path /home/you/kestrel/README.txt, what is README.txt?', choices: ['A folder', 'A command', 'A file at the end of the address'], answer: 2, page: 2, why: 'A path is read left to right, folder by folder; the last part is the file itself.' }
      ]
    },
    {
      id: 'p2-yaml',
      num: 2,
      title: 'Config Files & YAML',
      minutes: 10,
      summary: 'What a settings file is, how YAML writes settings as key: value, and how to read files like deployment.yaml.',
      pages: [
        {
          title: 'Programs need settings',
          body: [
            'Your phone has settings: brightness, ringtone, language. Programs have settings too: how many copies to run, which port to listen on, how much memory they may use.',
            'Instead of clicking switches, engineers write settings into plain text files called configuration files, or config files for short. Because they are just text, they can be read, reviewed, copied and saved in history like any other file.',
            'In this game almost every file you will touch is a config file: Makefile, Dockerfile, deployment.yaml, gateway.yaml and more.'
          ]
        },
        {
          title: 'YAML: key: value',
          body: [
            'YAML is a popular way to write config files. It is designed to be easy for people to read. Files whose names end in .yaml (or .yml) are YAML files.',
            'The basic rule is key: value. The key is the name of the setting, then a colon, then a space, then the value. For example replicas: 3 means "the setting called replicas is set to 3". The space after the colon is required: replicas:3 is a mistake.',
            'Values can be numbers (3), words (proxy), or yes/no values (true or false). Anything after a # on a line is a comment: a note for humans that the computer ignores.'
          ]
        },
        {
          title: 'Indentation and lists',
          body: [
            'Indentation means the spaces at the start of a line. In YAML it shows what belongs inside what, like sub-points under a heading. Lines indented under a key belong to that key.',
            'For example, under the key resources: you might see an indented line memory: 8Gi. That means memory is a setting inside resources. Always use spaces, never the Tab key, and keep the same number of spaces for things at the same level (usually 2).',
            'A line starting with a dash - is one item in a list. Under containers: you may see - name: proxy, which means "the first container in the list is called proxy".'
          ]
        },
        {
          title: 'Reading deployment.yaml line by line',
          body: [
            'deployment.yaml tells Kubernetes (you will meet it in Primer 5) how to run our app. kind: Deployment says what sort of thing this file describes. metadata: name: proxy gives it the name proxy.',
            'replicas: 3 says "always keep 3 copies running". image: ghcr.io/kestrel/proxy:v1 says which packaged app to run (you will meet images in Primer 4). resources: limits: memory: 8Gi says each copy may use at most 8 gibibytes of memory.',
            'You do not need to memorise any of this. The skill is reading slowly: find the key, read its value, and look at the indentation to see what it belongs to.'
          ]
        },
        {
          title: 'The GPU "driver" file: nvidia-device-plugin.yaml',
          body: [
            'In Era 0 you will see a file called nvidia-device-plugin.yaml. It looks scary, but it is just another YAML settings file.',
            'A GPU is a graphics card that does AI maths very fast. A driver is the software that lets a computer talk to that card. The device plugin is a small helper program that tells Kubernetes "this machine has 1 GPU you can use", so AI programs get placed on the right machine.',
            'nvidia-device-plugin.yaml simply asks Kubernetes to run that helper on every GPU machine. NVIDIA is the company that makes the graphics cards. You will see the whole picture in Primer 6.'
          ]
        }
      ],
      tasks: [
        {
          id: 'cat-1', goal: 'Read deployment.yaml and look for the broken line.', command: 'cat deployment.yaml', real: true,
          explain: 'cat shows the file. Read it slowly, key by key. One line breaks the YAML rule "a space after the colon".',
          output: ['kind: Deployment', 'metadata:', '  name: proxy', 'spec:', '  replicas:3        # <- broken: no space after the colon', '  image: ghcr.io/kestrel/proxy:v1']
        },
        {
          id: 'set-replicas', goal: 'Fix the broken line so replicas is 3.', command: 'set deployment.yaml replicas 3', real: false,
          explain: 'set <file> <key> <value> is a game shortcut that writes key: value correctly for you. On a real computer you would open the file in a text editor and type the fix.',
          output: ['deployment.yaml: replicas: 3   (fixed - now there is a space after the colon)']
        },
        {
          id: 'set-image', goal: 'Point the app at version 2 of its image.', command: 'set deployment.yaml image ghcr.io/kestrel/proxy:v2', real: false,
          explain: 'The image key says which packaged app to run. The part after the last colon (v2) is the version label, called a tag.',
          output: ['deployment.yaml: image: ghcr.io/kestrel/proxy:v2']
        },
        {
          id: 'cat-2', goal: 'Read the file again to check both changes.', command: 'cat deployment.yaml', real: true,
          explain: 'Always re-read a file after editing it. Engineers double-check because one wrong character can stop a whole system.',
          output: ['kind: Deployment', 'metadata:', '  name: proxy', 'spec:', '  replicas: 3', '  image: ghcr.io/kestrel/proxy:v2']
        }
      ],
      recap: {
        oneLine: 'A config file is a settings sheet; YAML writes each setting as key: value, and indentation shows what is inside what.',
        points: [
          'Config files hold a program\'s settings as plain text.',
          'YAML lines are key: value, with a space after the colon; # starts a comment.',
          'Indentation (spaces, not Tab) shows nesting; a dash - starts a list item.',
          'nvidia-device-plugin.yaml is just a settings file that makes Kubernetes aware of GPUs.'
        ]
      },
      quiz: [
        { q: 'Which line is valid YAML?', choices: ['replicas:3', 'replicas: 3', 'replicas = 3'], answer: 1, page: 1, why: 'YAML needs a colon followed by a space: replicas: 3.' },
        { q: 'What does indentation mean in YAML?', choices: ['Nothing, it is decoration', 'It shows which settings belong inside which', 'It marks a comment'], answer: 1, page: 2, why: 'Indented lines belong to the key above them, like sub-points under a heading.' },
        { q: 'What is nvidia-device-plugin.yaml for?', choices: ['It installs a video game', 'It tells Kubernetes which machines have GPUs', 'It stores passwords'], answer: 1, page: 4, why: 'It runs a helper that reports each machine\'s GPUs to Kubernetes so AI programs land on the right machine.' }
      ]
    },
    {
      id: 'p3-git',
      num: 3,
      title: 'Git: Save Points for Code',
      minutes: 10,
      summary: 'How Git keeps every version of a project as save points (commits) and shares them through origin.',
      pages: [
        {
          title: 'The problem Git solves',
          body: [
            'When you write a school essay you might save essay-v1, essay-v2, essay-final, essay-final-REAL. It gets messy fast, and if a friend edits a copy too, combining the two is painful.',
            'Git solves this properly for code and config files. It remembers every version of every file, who changed what, when, and why. You can always look back or return to an older version.',
            'Almost every software team in the world uses Git. In this game, everything lives in Git: no clicking settings by hand.'
          ]
        },
        {
          title: 'Repository and commit',
          body: [
            'A repository, or repo, is a project folder that Git is watching. git init turns an ordinary folder into a repo.',
            'A commit is a save point: a snapshot of your files at one moment, with a short message describing the change, like "fix replicas setting". Commits line up one after another to form the project\'s history.',
            'git status tells you what has changed since the last commit, and git log shows the list of commits so far.'
          ]
        },
        {
          title: 'Staging: choosing what goes into a save point',
          body: [
            'Before you commit, you choose which changed files to include. This is called staging, and you do it with git add.',
            'Think of it like packing an envelope: git add puts papers into the envelope, and git commit seals it and writes the label. Files you did not add stay out of that save point.',
            'So the everyday rhythm is: change files, git add them, git commit -m "message". The -m means "here is the message".'
          ]
        },
        {
          title: 'Origin: the shared copy',
          body: [
            'Your commits first live only on your own computer. Origin is the name for the shared copy of the repo on a server, such as GitHub. It is a bit like a shared Google Drive folder, but for code history.',
            'git push uploads your new commits to origin so teammates can get them. Later in the game, robots (like Argo CD) also watch origin and update the live system to match it.',
            'If your laptop breaks, the commits you pushed are still safe on origin.'
          ]
        }
      ],
      tasks: [
        {
          id: 'init', goal: 'Turn the kestrel folder into a Git repository.', command: 'git init', real: true,
          explain: 'git init tells Git to start watching this folder. It creates a hidden .git folder where the history will be kept.',
          output: ['Initialized empty Git repository in /home/you/kestrel/.git/']
        },
        {
          id: 'status', goal: 'Ask Git what has changed.', command: 'git status', real: true,
          explain: 'git status lists files that are new or changed since the last save point. Right now nothing has been saved, so everything is new ("untracked").',
          output: ['Untracked files:', '  Makefile', 'nothing added to commit yet']
        },
        {
          id: 'add', goal: 'Stage the Makefile for your first save point.', command: 'git add Makefile', real: true,
          explain: 'git add puts the Makefile into the "envelope" for the next commit. A Makefile is a file of handy shortcut commands for the project.',
          output: ['(staged: Makefile is ready to be committed)']
        },
        {
          id: 'commit', goal: 'Make your first save point with a message.', command: 'git commit -m "first commit"', accept: ["git commit -m 'first commit'", 'git commit -m "first commit."'], real: true,
          explain: 'git commit seals the envelope into a save point. -m "first commit" is the message that explains the change.',
          output: ['[main a1b2c3d] first commit', ' 1 file changed']
        },
        {
          id: 'log', goal: 'Look at the history of save points.', command: 'git log', accept: ['git log --oneline'], real: true,
          explain: 'git log lists commits, newest first. Each has a short ID (like a1b2c3d), an author, a date and the message.',
          output: ['a1b2c3d  first commit   (you, just now)']
        },
        {
          id: 'push', goal: 'Upload your save point to origin.', command: 'git push', accept: ['git push origin main', 'git push -u origin main'], real: true,
          explain: 'git push sends your new commits to origin, the shared copy on the server, so the team (and later the robots) can see them.',
          output: ['To origin', ' * main -> main   (your commit is now on the shared server)']
        }
      ],
      recap: {
        oneLine: 'Git keeps save points (commits) of your project, and push uploads them to the shared copy called origin.',
        points: [
          'A repository is a folder Git watches; git init starts it.',
          'A commit is a save point with a message; git log shows the history.',
          'git add stages files (packs the envelope); git commit seals it.',
          'Origin is the shared copy on a server; git push uploads your commits there.'
        ]
      },
      quiz: [
        { q: 'What is a commit?', choices: ['A save point of your files with a message', 'A server', 'A type of file'], answer: 0, page: 1, why: 'A commit is a snapshot of your files at one moment, plus a message saying what changed.' },
        { q: 'What must you do before git commit?', choices: ['git push', 'git add the files you want to include', 'Restart the computer'], answer: 1, page: 2, why: 'git add stages files; only staged files go into the commit.' },
        { q: 'What does git push do?', choices: ['Deletes old commits', 'Uploads your commits to origin', 'Creates a new folder'], answer: 1, page: 3, why: 'push sends your commits to origin, the shared copy on the server.' }
      ]
    },
    {
      id: 'p4-containers',
      num: 4,
      title: 'Containers: an App in a Box',
      minutes: 10,
      summary: 'Why apps are packed into containers, and how a Dockerfile becomes an image, a running container and a copy in a registry.',
      pages: [
        {
          title: '"It works on my computer!"',
          body: [
            'A program usually needs other things to run: a certain version of Python, some libraries (ready-made code it borrows), and some settings. Every computer has a slightly different mix of these installed.',
            'So a program that works perfectly on your laptop can crash on a server, simply because the server has a different Python version. Engineers joke about this all the time: "but it works on my computer!"',
            'Containers fix this by packing the program together with everything it needs.'
          ]
        },
        {
          title: 'What a container is',
          body: [
            'A container is a sealed box holding the app plus exactly the things it needs: the right Python, the right libraries, the right settings. The box runs the same way on any computer.',
            'Think of a shipping container. The ship, the crane and the truck do not care whether it holds bananas or bicycles: they all handle the same standard box. Servers treat software containers the same way.',
            'Docker is the most common tool for building and running containers.'
          ]
        },
        {
          title: 'Dockerfile, image, container',
          body: [
            'A Dockerfile is a recipe. Each line is one instruction, for example: FROM python:3.12 (start from a box that already has Python 3.12), COPY . /app (put our code inside), CMD uvicorn main:app (the command to start our app).',
            'An image is what you get when you follow the recipe: like a cooked meal that has been frozen and packed. docker build reads the Dockerfile and produces the image. An image never changes once built.',
            'A container is the frozen meal heated up and actually running. docker run starts a container from an image. You can start many containers from the same image.'
          ]
        },
        {
          title: 'The registry: a shop for images',
          body: [
            'Images are built on one computer but need to run on many others. A registry is a storage service where images are kept so any computer can download them. ghcr.io (GitHub\'s registry) is one example.',
            'docker push uploads an image to the registry. docker pull downloads it. Each image has a name and a tag, like ghcr.io/kestrel/proxy:v1, where v1 is the version label.',
            'Later, Kubernetes will pull our images from the registry automatically whenever it needs to start the app.'
          ]
        }
      ],
      tasks: [
        {
          id: 'cat-dockerfile', goal: 'Read the recipe: the Dockerfile.', command: 'cat Dockerfile', real: true,
          explain: 'The Dockerfile lists the steps to build our app\'s image: start from Python, copy the code in, and say how to start it.',
          output: ['FROM python:3.12          # start from a box with Python', 'COPY . /app               # put our code inside', 'CMD ["uvicorn", "main:app"]  # how to start the app']
        },
        {
          id: 'build', goal: 'Build an image from the recipe and name it proxy.', command: 'docker build -t proxy .', real: true,
          explain: 'docker build follows the Dockerfile. -t proxy names (tags) the image "proxy". The final dot means "use the Dockerfile in this folder".',
          output: ['Step 1/3 : FROM python:3.12', 'Step 2/3 : COPY . /app', 'Step 3/3 : CMD ["uvicorn", "main:app"]', 'Successfully built image proxy']
        },
        {
          id: 'images', goal: 'List the images on this computer.', command: 'docker images', accept: ['docker image ls'], real: true,
          explain: 'docker images shows the images stored on this computer: the frozen meals ready to heat up.',
          output: ['REPOSITORY   TAG      SIZE', 'proxy        latest   180MB']
        },
        {
          id: 'run', goal: 'Start a container from the image.', command: 'docker run proxy', accept: ['docker run -d proxy'], real: true,
          explain: 'docker run starts a container: the image, now actually running as a program.',
          output: ['INFO:     Uvicorn running on http://0.0.0.0:8000   (our app is alive inside its box)']
        },
        {
          id: 'push', goal: 'Upload the image to the registry.', command: 'docker push ghcr.io/kestrel/proxy:v1', accept: ['docker push proxy'], real: true,
          explain: 'docker push uploads the image to the registry so other computers (and later Kubernetes) can download it.',
          output: ['The push refers to ghcr.io/kestrel/proxy:v1', 'v1: pushed   (the image is now on the shelf in the registry)']
        }
      ],
      recap: {
        oneLine: 'A Dockerfile is a recipe, an image is the packed result, a container is it running, and a registry stores images.',
        points: [
          'Containers pack an app with everything it needs so it runs the same everywhere.',
          'A Dockerfile is the recipe; docker build turns it into an image.',
          'docker run starts a container from an image; one image can run as many containers.',
          'A registry stores images; docker push uploads and docker pull downloads.'
        ]
      },
      quiz: [
        { q: 'What is a Dockerfile?', choices: ['A running program', 'A recipe for building an image', 'A registry'], answer: 1, page: 2, why: 'The Dockerfile is the list of steps; building it produces an image.' },
        { q: 'What is the difference between an image and a container?', choices: ['They are the same', 'An image is the packed app; a container is that image running', 'A container is stored in Git'], answer: 1, page: 2, why: 'Image = frozen meal, container = the meal heated up and running.' },
        { q: 'Why push an image to a registry?', choices: ['So other computers can download and run it', 'To delete it', 'To make it smaller'], answer: 0, page: 3, why: 'The registry is a shared shelf; servers pull images from it.' }
      ]
    },
    {
      id: 'p5-kubernetes',
      num: 5,
      title: 'Kubernetes: the Manager of Boxes',
      minutes: 12,
      summary: 'How Kubernetes keeps the right number of containers running across many computers and replaces the ones that break.',
      pages: [
        {
          title: 'Why we need a manager',
          body: [
            'Running one container on one computer is easy. A real company runs hundreds of containers across many computers, all day and all night.',
            'Someone has to decide which computer each container runs on, notice when one crashes at 3 a.m., start a replacement, and add more copies when lots of users arrive. Doing that by hand is impossible.',
            'Kubernetes is the tireless manager that does all of this automatically. People often write it as K8s: a K, then 8 letters, then an s.'
          ]
        },
        {
          title: 'Cluster, nodes and the control plane',
          body: [
            'A cluster is the team of computers Kubernetes manages. Each computer in it is called a node.',
            'The control plane is the manager\'s office: it holds the plans and makes the decisions, like where to place each container. It does not run our app itself.',
            'Worker nodes are the computers that actually run the containers. In Era 0 you will build a control plane first, then join a GPU worker node to it.'
          ]
        },
        {
          title: 'Pods and Deployments',
          body: [
            'A pod is the smallest thing Kubernetes runs. It is a thin wrapper around usually one container (sometimes a few that must stay together). When you hear "pod", think "one running copy of the app".',
            'A Deployment is an instruction like "always keep 3 pods of the proxy app running". It is written in a YAML file, like the deployment.yaml you read in Primer 2.',
            'If a pod crashes, or its node breaks, Kubernetes notices the count dropped below 3 and starts a new pod by itself. Nobody has to wake up.'
          ]
        },
        {
          title: 'Desired state and kubectl',
          body: [
            'You do not tell Kubernetes the steps. You describe what you want (the desired state), for example "3 copies of this image", and Kubernetes keeps making reality match it, forever.',
            'kubectl (people say "cube-control") is the terminal command for talking to Kubernetes. kubectl apply -f deployment.yaml hands it a YAML file of desired state. kubectl get pods lists the running pods. kubectl get nodes lists the computers.',
            'Change the file (for example replicas: 5) and apply it again, and Kubernetes adds two more pods to match.'
          ]
        }
      ],
      tasks: [
        {
          id: 'nodes', goal: 'See which computers (nodes) are in the cluster.', command: 'kubectl get nodes', accept: ['kubectl get node', 'kubectl get no'], real: true,
          explain: 'kubectl get nodes lists the computers Kubernetes manages. Ready means the node is healthy and can run pods.',
          output: ['NAME            STATUS   ROLE', 'control-plane   Ready    control-plane', 'worker-1        Ready    worker']
        },
        {
          id: 'apply', goal: 'Hand Kubernetes the desired state in deployment.yaml.', command: 'kubectl apply -f deployment.yaml', real: true,
          explain: 'kubectl apply -f <file> sends a YAML file of desired state. -f means "from this file". Kubernetes reads replicas: 3 and starts 3 pods.',
          output: ['deployment.apps/proxy created   (desired state: 3 copies)']
        },
        {
          id: 'pods', goal: 'List the running pods.', command: 'kubectl get pods', accept: ['kubectl get pod', 'kubectl get po'], real: true,
          explain: 'kubectl get pods shows each running copy of the app and its status.',
          output: ['NAME      STATUS', 'proxy-1   Running', 'proxy-2   Running', 'proxy-3   Running']
        },
        {
          id: 'delete', goal: 'Break something on purpose: delete pod proxy-1, then watch.', command: 'kubectl delete pod proxy-1', real: true,
          explain: 'This removes one pod, like a crash would. Watch what Kubernetes does: the desired state still says 3, so it immediately starts a replacement.',
          output: ['pod "proxy-1" deleted', 'proxy-4   ContainerCreating   (Kubernetes noticed only 2 were left and started a new one)', 'proxy-4   Running             (back to 3 copies - nobody had to wake up)']
        },
        {
          id: 'scale', goal: 'Ask for 5 copies instead of 3.', command: 'set deployment.yaml replicas 5', real: false,
          explain: 'set is the game\'s shortcut for editing the file (simulated). Changing replicas to 5 changes the desired state; the picture shows Kubernetes adding two pods once the file is applied.',
          output: ['deployment.yaml: replicas: 5', '(applied) proxy-5 Running, proxy-6 Running   (now 5 copies)']
        }
      ],
      recap: {
        oneLine: 'Kubernetes keeps the number of boxes you asked for running across many computers, and replaces any that break.',
        points: [
          'A cluster is a team of computers called nodes; the control plane decides, worker nodes run.',
          'A pod is one running copy of the app, usually one container.',
          'A Deployment says how many pods to keep running; Kubernetes replaces crashed ones.',
          'You describe desired state in YAML; kubectl apply sends it and kubectl get shows what is running.'
        ]
      },
      quiz: [
        { q: 'What does a Deployment do?', choices: ['Stores images', 'Keeps a chosen number of pod copies running', 'Uploads code to origin'], answer: 1, page: 2, why: 'A Deployment holds the desired count of pods and Kubernetes keeps it true.' },
        { q: 'A pod crashes. What happens?', choices: ['The app is down until someone fixes it', 'Kubernetes starts a replacement automatically', 'The whole cluster restarts'], answer: 1, page: 2, why: 'The count dropped below the desired number, so Kubernetes starts a new pod by itself.' },
        { q: 'What is the control plane?', choices: ['The manager\'s office that makes decisions', 'A GPU', 'A YAML file'], answer: 0, page: 1, why: 'The control plane holds the plans and decides where pods run; worker nodes do the running.' }
      ]
    },
    {
      id: 'p6-gpu-serving',
      num: 6,
      title: 'GPUs, AI Models & the Gateway',
      minutes: 12,
      summary: 'Why AI models need GPUs, what the driver, device plugin, model server and gateway each do, and how one chat request travels.',
      pages: [
        {
          title: 'What an AI model is',
          body: [
            'An AI chat model, called an LLM (large language model), is basically a huge file of numbers, often many gigabytes, learned from lots of text.',
            'To answer one question, the computer does billions of small multiplications with those numbers, one word (token) at a time. That is why answers appear word by word.',
            'Kestrel AI\'s product is a chat assistant, so running these models quickly and cheaply is the heart of the platform you will build.'
          ]
        },
        {
          title: 'CPU vs GPU',
          body: [
            'A normal processor, the CPU, is like a few very clever workers: great at complicated tasks one after another.',
            'A GPU (graphics card) is like thousands of simpler workers all doing small maths at the same time. AI is exactly that kind of work, so a GPU runs a model many times faster than a CPU.',
            'GPUs are expensive and limited, so a big part of the job is making sure they are used well and not wasted.'
          ]
        },
        {
          title: 'Driver and device plugin',
          body: [
            'A driver is the software that lets the computer talk to a piece of hardware, here the GPU. Without it, the GPU is just an expensive brick.',
            'Kubernetes does not know about GPUs on its own. The NVIDIA device plugin (started from nvidia-device-plugin.yaml) runs on each GPU node and reports "this node has 1 GPU".',
            'Then, when an AI pod asks for a GPU, Kubernetes knows to place it on a node that has one free.'
          ]
        },
        {
          title: 'The model server: vLLM',
          body: [
            'A model server is the program that loads the model file into the GPU\'s memory and answers requests. In this game we use vLLM, a popular open-source model server.',
            'vllm-server.yaml is the Kubernetes file that runs vLLM as a pod and asks for one GPU for it.',
            'vLLM can answer many users at once by cleverly sharing the GPU between their requests.'
          ]
        },
        {
          title: 'The gateway and a request\'s journey',
          body: [
            'A gateway is the front door. Every user request comes in through it, and it forwards each one to the right model server. It can also check who is asking, block bad requests and count usage.',
            'gateway.yaml is the file that sets up this front door in Kubernetes.',
            'The full journey: a user types a question, it reaches the gateway, the gateway sends it to vLLM on a GPU node, and the answer streams back word by word the same way. curl is a terminal command that sends a web request, so you can play the user.'
          ]
        }
      ],
      tasks: [
        {
          id: 'gpu-node', goal: 'Look at the nodes and spot the one with a GPU.', command: 'kubectl get nodes', accept: ['kubectl get node', 'kubectl get no'], real: true,
          explain: 'Same command as Primer 5. This time look at the GPU column: worker-gpu has a GPU, but Kubernetes cannot use it yet (0 visible).',
          output: ['NAME            STATUS   GPU', 'control-plane   Ready    -', 'worker-gpu      Ready    0 visible   (the card is there, but Kubernetes cannot see it yet)']
        },
        {
          id: 'plugin', goal: 'Start the device plugin so Kubernetes can see the GPU.', command: 'kubectl apply -f nvidia-device-plugin.yaml', real: true,
          explain: 'This runs the NVIDIA device plugin on GPU nodes. It reports the GPU to Kubernetes, so pods that ask for a GPU can be placed there.',
          output: ['daemonset.apps/nvidia-device-plugin created', 'worker-gpu   nvidia.com/gpu: 1   (Kubernetes can now see 1 GPU)']
        },
        {
          id: 'vllm', goal: 'Start the model server, vLLM, on the GPU.', command: 'kubectl apply -f vllm-server.yaml', real: true,
          explain: 'This creates a pod running vLLM that asks for 1 GPU. Kubernetes places it on worker-gpu and vLLM loads the model into GPU memory.',
          output: ['deployment.apps/vllm created', 'vllm-1   Running on worker-gpu   (model loaded into GPU memory)']
        },
        {
          id: 'gateway', goal: 'Open the front door: apply the gateway.', command: 'kubectl apply -f gateway.yaml', real: true,
          explain: 'This sets up the gateway, the front door that receives user requests and forwards them to vLLM.',
          output: ['gateway.gateway.networking.k8s.io/kestrel created', 'route: /chat -> vllm   (requests to /chat now reach the model)']
        },
        {
          id: 'curl', goal: 'Play the user: send a question and watch the answer stream in.', command: 'curl -N http://gateway/chat', accept: ['curl -N gateway/chat', 'curl http://gateway/chat'], real: true,
          explain: 'curl sends a web request from the terminal. -N means "show the answer as it arrives", so you see it stream word by word.',
          output: ['> Hello! What is Kestrel AI?', 'Kestrel ... AI ... is ... a ... chat ... assistant ... platform.   (streamed word by word from the GPU)']
        }
      ],
      recap: {
        oneLine: 'GPUs do AI maths fast; the device plugin tells Kubernetes about them; vLLM runs the model; the gateway is the front door for requests.',
        points: [
          'An LLM is a big file of numbers; answering means billions of small multiplications.',
          'A GPU does many small calculations at once, so it runs AI far faster than a CPU.',
          'The driver lets the computer use the GPU; the device plugin makes Kubernetes aware of it.',
          'vLLM loads the model on the GPU and answers; the gateway receives requests and forwards them.'
        ]
      },
      quiz: [
        { q: 'Why do AI models run on GPUs?', choices: ['GPUs do many small calculations at the same time', 'GPUs have more disk space', 'GPUs connect to the internet'], answer: 0, page: 1, why: 'AI is huge numbers of small multiplications, exactly what thousands of GPU workers do in parallel.' },
        { q: 'What does the device plugin do?', choices: ['Draws pictures', 'Tells Kubernetes a node has GPUs', 'Stores the model file'], answer: 1, page: 2, why: 'It reports each node\'s GPUs to Kubernetes so GPU pods can be placed correctly.' },
        { q: 'What is the gateway?', choices: ['The front door that receives requests and forwards them to the model', 'A type of GPU', 'A Git command'], answer: 0, page: 4, why: 'Every request enters through the gateway, which routes it to vLLM.' }
      ]
    }
  ];

  // Era 0 Foundation id -> the Primer that explains what it builds.
  var ERA0_PRIMER_LINKS = {
    's0-git': 'p3-git',
    's0-docker': 'p4-containers',
    's0-k8s-cp': 'p5-kubernetes',
    's0-k8s-worker': 'p6-gpu-serving',
    's0-gateway': 'p6-gpu-serving'
  };

  AIPE.PRIMERS = PRIMERS;
  AIPE.ERA0_PRIMER_LINKS = ERA0_PRIMER_LINKS;
  if (typeof module !== 'undefined' && module.exports) module.exports = { PRIMERS: PRIMERS, ERA0_PRIMER_LINKS: ERA0_PRIMER_LINKS };
})(typeof globalThis !== 'undefined' ? globalThis : window);
