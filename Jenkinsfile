// =====================================================================
//  EduProf — pipeline Jenkins (intégration et déploiement continus)
//  Jenkins vérifie GitHub toutes les 2 minutes ; à chaque nouveau commit :
//  récupération du code → installation → tests → construction des images
//  → déploiement avec Docker Compose → vérification que le site répond.
// =====================================================================
pipeline {
  agent any

  options {
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  triggers {
    pollSCM('H/2 * * * *')
  }

  environment {
    COMPOSE_PROJECT_NAME = 'eduprof'
  }

  stages {
    stage('Récupération du code') {
      steps {
        checkout scm
        sh 'git log -1 --oneline'
      }
    }

    stage('Outils') {
      steps {
        sh 'node --version && npm --version && docker --version && docker compose version'
      }
    }

    stage('Installation') {
      steps {
        sh 'npm ci'
      }
    }

    stage('Tests') {
      steps {
        sh 'npm test'
      }
    }

    stage('Construction des images') {
      steps {
        sh 'docker compose build backend frontend'
      }
    }

    stage('Déploiement') {
      steps {
        sh 'docker compose up -d db backend frontend'
      }
    }

    stage('Vérification') {
      steps {
        sh '''
          for i in $(seq 1 40); do
            if docker compose exec -T frontend wget -qO- http://127.0.0.1/api/sante | grep -q '"base":"ok"'; then
              docker compose exec -T frontend wget -qO- http://127.0.0.1/api/sante
              echo
              docker compose ps
              exit 0
            fi
            sleep 3
          done
          docker compose ps
          exit 1
        '''
      }
    }
  }

  post {
    success {
      echo 'EduProf est testé et déployé : http://localhost:8080'
    }
    failure {
      sh 'docker compose logs --tail 50 || true'
    }
  }
}
