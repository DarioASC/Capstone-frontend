import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [RouterLink, RouterLinkActive], // <-- Agregamos RouterLinkActive aquí
  templateUrl: './menu.html',
  styleUrl: './menu.scss'
})
export class MenuComponent {}